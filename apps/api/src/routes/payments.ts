import {checkout,banks,billingConfig} from "../lib/billing";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { auth } from "../lib/auth/middleware";
import { AppError } from "../lib/errors";
import {
  createBinderPayQris,
  createBinderPayReference,
  getBinderPayConfig,
  sha256Hex,
} from "../lib/binderpay";
import { sendData } from "../lib/respond";

const qrisSchema = z
  .object({
    order_id: z.string().uuid(),
    cash_portion_idr:z.number().int().positive().max(Number.MAX_SAFE_INTEGER).optional(),
  })
  .strict();

export async function paymentRoutes(app: FastifyInstance) {
  app.get(
    "/v1/payments/:id/status",
    { preHandler: auth({ tenant: true, permission: "payments:read" }) },
    async (request) => {
      const paymentId = String((request.params as { id: string }).id);
      const { data: payment, error } = await app.supabase
        .from("payments")
        .select("*")
        .eq("id", paymentId)
        .eq("tenant_id", request.tenantContext!.tenant.id)
        .maybeSingle();
      if (error)
        throw new AppError("DATABASE_ERROR", "Gagal memuat pembayaran.", 503);
      if (!payment)
        throw new AppError("NOT_FOUND", "Pembayaran tidak ditemukan.", 404);
      const context = request.tenantContext!;
      if (context.role === "cashier") {
        const { data: order } = await app.supabase
          .from("orders")
          .select("id")
          .eq("tenant_id", context.tenant.id)
          .eq("branch_id", context.branch?.id)
          .eq("id", payment.order_id)
          .maybeSingle();
        if (!order)
          throw new AppError("NOT_FOUND", "Pembayaran tidak ditemukan.", 404);
      }
      return { payment };
    },
  );

  const authorize = auth({
    tenant: true,
    permission: "payments:write",
    write: true,
    branch: true,
  });
  async function checkBranch(tenantId: string, branchId: unknown) {
    const { data, error } = await app.supabase
      .from("pos_branch_qris")
      .select("enabled")
      .eq("tenant_id", tenantId)
      .eq("branch_id", branchId)
      .maybeSingle();
    if (error)
      throw new AppError(
        "DATABASE_ERROR",
        "Pengaturan QRIS cabang belum tersedia. Hubungi Admin OMZETARA.",
        503,
      );
    if (data?.enabled !== true)
      throw new AppError(
        "QRIS_BRANCH_DISABLED",
        "QRIS nonaktif di cabang ini. Minta Admin Toko mengaktifkannya di Desktop & tablet.",
        403,
      );
  }
  function merchant(tenantId: string) {
    const config = getBinderPayConfig();
    if (
      !config ||
      (process.env.BINDERPAY_MERCHANT_TENANT_ID?.trim() &&
        process.env.BINDERPAY_MERCHANT_TENANT_ID.trim() !== tenantId) ||
      config.baseUrl !==
        (config.environment === "sandbox"
          ? "https://api-sandbox.binderpay.id"
          : "https://api.binderpay.id")
    ) {
      throw new AppError(
        "QRIS_DISABLED",
        "QRIS platform belum tersedia untuk cabang ini. Hubungi Admin OMZETARA.",
        503,
      );
    }
    return config;
  }

  app.get(
    "/v1/payments/qris/availability",
    { preHandler: authorize },
    async (request, reply) => {
      reply.header("Cache-Control", "no-store");
      if (
        request.principal?.kind !== "user" ||
        request.tenantContext?.role !== "cashier"
      )
        throw new AppError("FORBIDDEN", "Akun kasir diperlukan.", 403);
      await checkBranch(
        String(request.tenantContext!.tenant.id),
        request.tenantContext!.branch!.id,
      );
      const config = merchant(String(request.tenantContext!.tenant.id));
      return { environment: config.environment,va:Boolean(billingConfig(String(request.tenantContext!.tenant.id))) };
    },
  );

  app.post("/v1/payments/va",{preHandler:authorize,config:{rateLimit:{max:15,timeWindow:60000}}},async(request,reply)=>{
 const c=request.tenantContext!,t=String(c.tenant.id)
 if(request.principal?.kind!=="user"||c.role!=="cashier")throw new AppError("FORBIDDEN","Akun kasir diperlukan.",403)
 const body=z.object({id:z.string().uuid(),bank:banks}).strict().parse(request.body)
 await checkBranch(t,c.branch!.id)
 const {data:o}=await app.supabase.from("orders").select("id,total_idr").eq("tenant_id",t).eq("branch_id",c.branch!.id).eq("source","pos").eq("id",body.id).maybeSingle()
 if(!o)throw new AppError("NOT_FOUND","Pesanan kasir tidak ditemukan.",404)
 try{
 const x=await checkout(app.supabase,t,null,null,o.id,body.bank,Number(o.total_idr))
 if(x.state!=="pending")throw Error()
 reply.header("Cache-Control","no-store")
 return {code:x.code,bank:x.channel,expires:x.expires,fee:x.fee,expected:x.expected,live:x.live}
 }catch{throw new AppError("CONFLICT","VA belum dapat dibuat. Periksa status dan konfigurasi merchant.",409)}
 })
  app.post(
    "/v1/payments/qris",
    {
      preHandler: authorize,
      config: { rateLimit: { max: 30, timeWindow: 60000 } },
    },
    async (request, reply) => {
      if (
        request.principal?.kind !== "user" ||
        request.tenantContext?.role !== "cashier"
      )
        throw new AppError("FORBIDDEN", "Akun kasir diperlukan.", 403);
      const { order_id: orderId,cash_portion_idr:cash } = qrisSchema.parse(request.body);
      const context = request.tenantContext!;
      const tenantId = String(context.tenant.id);
      const { data: order, error } = await app.supabase
        .from("orders")
        .select("id,total_idr,paid_at,status,source")
        .eq("id", orderId)
        .eq("tenant_id", tenantId)
        .eq("branch_id", context.branch!.id)
        .maybeSingle();
      if (error)
        throw new AppError("DATABASE_ERROR", "Gagal membaca pesanan.", 503);
      if (!order)
        throw new AppError("NOT_FOUND", "Pesanan tidak ditemukan.", 404);
      if (
        order.paid_at ||
        ["completed", "cancelled", "refunded"].includes(order.status)
      )
        throw new AppError(
          "CONFLICT",
          "Periksa status pesanan di riwayat.",
          409,
        );
      if(order.source==="self_order"){
        const {data:matched,error:matchError}=await app.supabase.from("counter_orders").select("verified_at")
          .eq("tenant_id",tenantId).eq("order_id",orderId).eq("verified_by",request.principal.userId)
          .gte("verified_at",new Date(Date.now()-300000).toISOString()).maybeSingle();
        const day=Number(new Intl.DateTimeFormat("en-US",{timeZone:"Asia/Jakarta",month:"2-digit",day:"2-digit"}).format(new Date()).replace("/",""));
        if(matchError||!matched||!(day>=1223&&day<=1227||day===1231||day>=101&&day<=103))
          throw new AppError("CONFLICT","Cocokkan pesanan melalui QRIS di kasir.",409);
      }
      const total = Number(order.total_idr);
      if (!Number.isSafeInteger(total) || total < 100)
        throw new AppError("INVALID_AMOUNT", "Minimum QRIS Rp100.", 422);
      const config = merchant(tenantId);
      const environment = config.environment;
      const { data: rows, error: readError } = await app.supabase
        .from("payments")
        .select(
          "id,provider,provider_reference,amount_idr,payment_method,status,metadata,cash_portion_idr,split_actor",
        )
        .eq("tenant_id", tenantId)
        .eq("order_id", orderId);
      if (readError)
        throw new AppError(
          "DATABASE_ERROR",
          "Gagal memeriksa pembayaran.",
          503,
        );
      const previous = rows ?? [];
      const active = previous.find(
        (p) => !["expired", "failed", "cancelled"].includes(p.status),
      );
      reply.header("Cache-Control", "no-store");
      if (active) {
        const qr = active.metadata?.qris;
        const portion=Number(active.cash_portion_idr??0);
        if (
          active.provider !== "binderpay" ||
          active.payment_method !== "qris" ||
          active.status !== "awaiting_customer" ||
          active.metadata?.environment !== environment ||
          !active.metadata?.desktop_qris ||
          (active.metadata?.app_branch_id
            ? active.metadata.app_branch_id !== context.branch!.id ||
              active.metadata.platform_partner !==
                sha256Hex(config.partnerId) ||
              active.metadata.app_tenant_id !== tenantId
            : process.env.BINDERPAY_MERCHANT_TENANT_ID?.trim() !== tenantId) ||
          !Number.isSafeInteger(portion)||portion<0||(cash!==undefined && cash!==portion)||
          Number(active.amount_idr)+portion !== total ||
          !qr?.content ||
          !(Date.parse(qr.expires_at) > Date.now())
        ) {
          throw new AppError(
            "PAYMENT_PENDING",
            "Pembayaran sedang diperiksa. Buka Riwayat sebelum mencoba lagi.",
            409,
          );
        }
        return sendData(reply, request, {
          paymentId: active.id,
          orderId,
          environment,
          cashPortionIdr:portion,
          amountIdr: qr.provider_amount_idr,
          content: qr.content,
          expiresAt: qr.expires_at,
        });
      }

      const amountIdr=total-(cash??0);
      if(amountIdr<100 || (cash && order.source==="self_order"))
        throw new AppError("INVALID_AMOUNT","Pembayaran gabungan khusus pesanan kasir. Sisa QRIS minimal Rp100.",422);
      await checkBranch(tenantId, context.branch!.id);
      // Reserve before contacting the provider. The unique active-payment index
      // and attempt key prevent two terminals from issuing different codes.
      const idempotencyKey =
        "order:" + orderId + ":desktop-qris:" + previous.length;
      const providerReference = await createBinderPayReference(orderId);
      const meta = {
        source: "desktop",
        desktop_qris: true,
        counter_only: order.source==="self_order",
        environment,
        app_branch_id: context.branch!.id,
        app_tenant_id: tenantId,
        platform_partner: sha256Hex(config.partnerId),
      };
      const { data: reserved, error: insertError } = await app.supabase
        .from("payments")
        .insert({
          tenant_id: tenantId,
          order_id: orderId,
          provider: "binderpay",
          payment_method: "qris",
          provider_reference: providerReference,
          amount_idr: amountIdr,
          ...(cash?{cash_portion_idr:cash,split_actor:request.principal.userId}:{}),
          status: "created",
          idempotency_key: idempotencyKey,
          metadata: meta,
        })
        .select("id")
        .single();
      if (insertError?.code === "23505")
        throw new AppError(
          "PAYMENT_PENDING",
          "Permintaan sedang diproses. Periksa kembali.",
          409,
        );
      if (!reserved || insertError)
        throw new AppError(
          "DATABASE_ERROR",
          "Gagal menyiapkan pembayaran.",
          503,
        );
      const paymentId = reserved.id;
      try {
        const intent = await createBinderPayQris(
          {
            tenantId,
            orderId,
            amountIdr,
            method: "qris",
            providerReference,
            idempotencyKey,
          },
          config,
        );
        if (
          intent.providerReference !== providerReference ||
          !Number.isSafeInteger(intent.providerAmountIdr) ||
          intent.providerAmountIdr < amountIdr ||
          intent.expiresAt.getTime() <= Date.now()
        )
          throw new Error("Invalid QRIS");
        const expiresAt = intent.expiresAt.toISOString();
        const qris = {
          content: intent.qrContent,
          expires_at: expiresAt,
          provider_amount_idr: intent.providerAmountIdr,
          fee_amount_idr: intent.feeAmountIdr,
          contract_id: intent.contractId,
        };
        const { data: updated, error: writeError } = await app.supabase
          .from("payments")
          .update({
            status: "awaiting_customer",
            metadata: { ...meta, qris },
            updated_at: new Date().toISOString(),
          })
          .eq("tenant_id", tenantId)
          .eq("id", paymentId)
          .eq("status", "created")
          .eq("provider_reference", providerReference)
          .select("id")
          .maybeSingle();
        if (writeError || !updated) throw new Error("Payment changed");
        return sendData(
          reply,
          request,
          {
            paymentId,
            orderId,
            environment,
            cashPortionIdr:cash??0,
            amountIdr: intent.providerAmountIdr,
            content: intent.qrContent,
            expiresAt,
          },
          201,
        );
      } catch {
        // An ambiguous timeout must not free the order for a second collection.
        await app.supabase
          .from("payments")
          .update({ status: "under_review" })
          .eq("tenant_id", tenantId)
          .eq("id", paymentId)
          .eq("status", "created");
        throw new AppError(
          "QRIS_REVIEW",
          "QRIS belum terkonfirmasi. Minta admin memeriksa pembayaran.",
          502,
        );
      }
    },
  );
}
