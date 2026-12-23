import { createHash, randomBytes, randomInt } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { auth, requireUserPrincipal } from "../lib/auth/middleware";
import { AppError } from "../lib/errors";
import { sendData } from "../lib/respond";

const registerDeviceSchema = z.object({
  name: z.string().trim().min(1).max(120),
  platform: z.enum(["pos_web", "pos_desktop", "pos_tablet", "customer_display", "other"]).default("pos_web"),
  app_version: z.string().max(40).optional(),
});

const pairingSchema = z.object({
  device_id: z.string().uuid(),
  code: z.string().trim().min(6).max(6),
});

function hash(value: string): string {
  return createHash("sha256").update(value).digest("hex");
}

async function deviceFromToken(
  app: FastifyInstance,
  token: string | undefined,
): Promise<Record<string, unknown> | null> {
  if (!token) return null;
  const { data: device } = await app.supabase
    .from("device_registry")
    .select("*")
    .eq("token_hash", hash(token))
    .eq("status", "active")
    .is("revoked_at", null)
    .maybeSingle();
  return device;
}

export async function deviceRoutes(app: FastifyInstance) {
  const platform = z.enum(["desktop", "tablet"]);
  app.post("/v1/installations/activate", {
    config: { rateLimit: { max: 6, timeWindow: 60000, keyGenerator: (req) => req.ip } },
  }, async (request, reply) => {
    const input = z.object({ platform, pin: z.string().regex(/^[0-9]{8}$/) }).strict().parse(request.body);
    const token = "pos_" + randomBytes(32).toString("hex");
    // The database trigger checks expiry, membership and license in this same update.
    const { data, error } = await app.supabase.from("pos_installations")
      .update({ pin_hash: null, token_hash: hash(token), connected_at: new Date().toISOString() })
      .eq("pin_hash", hash(input.pin)).eq("platform", input.platform)
      .is("revoked_at", null).is("connected_at", null).select("id").maybeSingle();
    if (error && error.code !== "P0001") {
      throw new AppError("DATABASE_ERROR", "Database aktivasi tidak tersedia. Hubungi Admin OMZETARA.", 503);
    }
    if (!data) throw new AppError("INVALID_PIN", "Kode salah, kedaluwarsa atau sudah digunakan.", 403);
    reply.header("Cache-Control", "no-store");
    return sendData(reply, request, { token });
  });

  app.post("/v1/installations/check", async (request, reply) => {
    const input = z.object({ platform }).parse(request.body);
    const token = request.headers["x-device-token"];
    if (typeof token !== "string") throw new AppError("DEVICE_REQUIRED", "Aktivasi diperlukan.", 403);
    const { data, error } = await app.supabase.from("pos_live_tokens").select("tenant_id,branch_id")
      .eq("token_hash", hash(token)).eq("platform", input.platform).maybeSingle();
    if (error) throw new AppError("DATABASE_ERROR", "Status perangkat belum tersedia.", 503);
    if (!data) throw new AppError("DEVICE_REQUIRED", "Akses tidak aktif. Hubungi admin cabang.", 403);
    return sendData(reply, request, data);
  });

  app.post(
    "/v1/devices/register",
    { preHandler: auth({ tenant: true, permission: "devices:write", write: true }) },
    async (request, reply) => {
      const body = registerDeviceSchema.parse(request.body);
      const context = request.tenantContext!;
      const principal = request.principal;
      const token = `dev_${randomBytesHex(32)}`;
      const { data, error } = await app.supabase
        .from("device_registry")
        .insert({
          tenant_id: context.tenant.id,
          branch_id: context.branch?.id ?? null,
          user_id: principal?.kind === "user" ? principal.userId : null,
          name: body.name,
          platform: body.platform,
          app_version: body.app_version ?? null,
          token_hash: hash(token),
          status: "active",
        })
        .select("*")
        .single();
      if (error) throw new AppError("DATABASE_ERROR", "Gagal mendaftarkan device.", 503);
      const { token_hash, id: _id, ...safeDevice } = data;
      return sendData(reply, request, { device: safeDevice, device_token: token }, 201);
    },
  );

  app.get("/v1/devices", { preHandler: auth({ tenant: true, permission: "devices:read" }) }, async (request) => {
    const context = request.tenantContext!;
    let query = app.supabase
      .from("device_registry")
      .select("*")
      .eq("tenant_id", context.tenant.id)
      .order("created_at", { ascending: false })
      .limit(200);
    if (context.role === "cashier") {
      const principal = request.principal;
      query = query.eq("user_id", principal?.kind === "user" ? principal.userId : "");
    }
    const { data, error } = await query;
    if (error) throw new AppError("DATABASE_ERROR", "Gagal memuat device.", 503);
    return { devices: (data ?? []).map(({ token_hash, ...device }) => device) };
  });

  app.post(
    "/v1/devices/:id/revoke",
    { preHandler: auth({ tenant: true, permission: "devices:manage", write: true }) },
    async (request, reply) => {
      const context = request.tenantContext!;
      const { data: device, error } = await app.supabase
        .from("device_registry")
        .select("id,user_id")
        .eq("id", String((request.params as { id: string }).id))
        .eq("tenant_id", context.tenant.id)
        .maybeSingle();
      if (error) throw new AppError("DATABASE_ERROR", "Gagal memuat device.", 503);
      if (!device) throw new AppError("NOT_FOUND", "Device tidak ditemukan.", 404);
      const principal = request.principal;
      if (context.role === "cashier" && (!principal || principal.kind !== "user" || device.user_id !== principal.userId)) {
        throw new AppError("FORBIDDEN", "Kasir hanya dapat mencabut device miliknya.", 403);
      }
      const { data, error: updateError } = await app.supabase
        .from("device_registry")
        .update({ status: "revoked", revoked_at: new Date().toISOString() })
        .eq("id", device.id)
        .select("id,status,revoked_at")
        .maybeSingle();
      if (updateError) throw new AppError("DATABASE_ERROR", "Gagal mencabut device.", 503);
      return sendData(reply, request, data);
    },
  );

  app.post(
    "/v1/customer-displays/pairing-requests",
    async (request, reply) => {
      const token = request.headers["x-device-token"];
      if (typeof token !== "string" || !token) {
        throw new AppError("UNAUTHORIZED", "X-Device-Token diperlukan.", 401);
      }
      const device = await deviceFromToken(app, token);
      if (!device) throw new AppError("UNAUTHORIZED", "Device tidak valid atau sudah dicabut.", 401);

      const code = String(randomInt(0, 1_000_000)).padStart(6, "0");
      const { data, error } = await app.supabase
        .from("customer_displays")
        .insert({
          device_id: device.id,
          tenant_id: device.tenant_id,
          branch_id: device.branch_id,
          status: "pending",
          pairing_code_hash: hash(code),
          pairing_expires_at: new Date(Date.now() + 5 * 60_000).toISOString(),
          session_token_hash: null,
        })
        .select("id,device_id,tenant_id,branch_id,pairing_expires_at")
        .single();
      if (error) throw new AppError("DATABASE_ERROR", "Gagal membuat permintaan pairing.", 503);
      return sendData(reply, request, { pairing_id: data.id, code, expires_at: data.pairing_expires_at }, 201);
    },
  );

  app.post(
    "/v1/customer-displays/approve",
    { preHandler: auth({ tenant: true, permission: "customer_displays:manage", write: true, branch: true }) },
    async (request, reply) => {
      const body = pairingSchema.parse(request.body);
      const context = request.tenantContext!;
      const { data: pairing } = await app.supabase
        .from("customer_displays")
        .select("*")
        .eq("id", body.device_id)
        .eq("tenant_id", context.tenant.id)
        .eq("status", "pending")
        .maybeSingle();
      if (!pairing) throw new AppError("NOT_FOUND", "Permintaan pairing tidak ditemukan.", 404);
      if (pairing.pairing_code_hash !== hash(body.code)) {
        throw new AppError("FORBIDDEN", "Kode pairing tidak valid.", 403);
      }
      if (new Date(pairing.pairing_expires_at).getTime() <= Date.now()) {
        throw new AppError("CONFLICT", "Permintaan pairing kedaluwarsa.", 409);
      }

      const sessionToken = `cds_${randomBytesHex(32)}`;
      const principal = request.principal;
      const { data, error } = await app.supabase
        .from("customer_displays")
        .update({
          status: "approved",
          approved_by: principal?.kind === "user" ? principal.userId : null,
          approved_at: new Date().toISOString(),
          session_token_hash: hash(sessionToken),
        })
        .eq("id", pairing.id)
        .select("id,device_id,tenant_id,branch_id,approved_at")
        .single();
      if (error) throw new AppError("DATABASE_ERROR", "Gagal menyetujui pairing.", 503);
      return sendData(reply, request, { display: data, session_token: sessionToken }, 201);
    },
  );

  app.post("/v1/customer-displays/reconnect", async (request, reply) => {
    const token = request.headers["x-device-token"];
    if (typeof token !== "string" || !token) {
      throw new AppError("UNAUTHORIZED", "X-Device-Token diperlukan.", 401);
    }
    const { data: display } = await app.supabase
      .from("customer_displays")
      .select("*")
      .eq("session_token_hash", hash(token))
      .eq("status", "approved")
      .is("revoked_at", null)
      .maybeSingle();
    if (!display) throw new AppError("UNAUTHORIZED", "Sesi display tidak valid.", 401);

    await app.supabase.from("customer_displays").update({ last_seen_at: new Date().toISOString() }).eq("id", display.id);
    return sendData(reply, request, {
      display_id: display.id,
      tenant_id: display.tenant_id,
      branch_id: display.branch_id,
      status: "approved",
    });
  });

  app.delete(
    "/v1/customer-displays/:id/revoke",
    { preHandler: auth({ tenant: true, permission: "customer_displays:manage", write: true }) },
    async (request, reply) => {
      const context = request.tenantContext!;
      const { data, error } = await app.supabase
        .from("customer_displays")
        .update({ status: "revoked", revoked_at: new Date().toISOString() })
        .eq("id", String((request.params as { id: string }).id))
        .eq("tenant_id", context.tenant.id)
        .select("id,status,revoked_at")
        .maybeSingle();
      if (error) throw new AppError("DATABASE_ERROR", "Gagal mencabut display.", 503);
      if (!data) throw new AppError("NOT_FOUND", "Display tidak ditemukan.", 404);
      return sendData(reply, request, data);
    },
  );
}

function randomBytesHex(length: number): string {
  return randomBytes(length).toString("hex");
}
