import { createHash } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { auth, requireUserPrincipal } from "../lib/auth/middleware";
import { sendData } from "../lib/respond";
import { AppError } from "../lib/errors";
export async function customerRoutes(app: FastifyInstance) {
  const options = {
    preHandler: auth({
      tenant: true,
      branch: true,
      permission: "orders:write",
      write: true,
    }),
    config: { rateLimit: { max: 45, timeWindow: 60000 } },
  };
  app.post("/v1/points", options, async (req, reply) => {
    const ctx = req.tenantContext!,
      actor = requireUserPrincipal(req);
    const { op, oid, pass } = z
      .object({
        op: z.enum(["receipt", "preview", "redeem", "attach"]),
        oid: z.string().uuid().optional(),
        pass: z
          .string()
          .regex(/^[PR][0-9A-F]{11}$/)
          .optional(),
      })
      .strict()
      .parse(req.body);
    const { data, error } = await app.supabase.rpc(op==="receipt"?"receipt_info":"point_staff", {
      t: ctx.tenant.id,
      actor: actor.userId,
      branch: ctx.branch!.id,
      op,
      oid: oid ?? null,
      pass: pass ?? null,
      settings: {},
    });
    if (error)
      throw new AppError("CONFLICT", "Periksa kode dan saldo poin.", 409);
    reply.header("Cache-Control", "no-store");
    return sendData(reply, req, data);
  });
  app.post("/v1/display-scan", options, async (req, reply) => {
    const ctx = req.tenantContext!,
      actor = requireUserPrincipal(req),
      token = req.headers["x-device-token"];
    if (typeof token !== "string" || !token.startsWith("pos_"))
      throw new AppError("FORBIDDEN", "Aktivasi perangkat diperlukan.", 403);
    const { mid, action, kind, ticket } = z
      .object({
        mid: z.string().uuid(),
        action: z.enum(["start", "read", "cancel"]),
        kind: z.enum(["member", "reward", "order"]),
        ticket: z.string().uuid().optional(),
      })
      .strict()
      .parse(req.body);
    const { data, error } = await app.supabase.rpc("display_control", {
      t: ctx.tenant.id,
      b: ctx.branch!.id,
      a: actor.userId,
      device: createHash("sha256").update(token).digest("hex"),
      mid,
      action,
      kind_in: kind,
      key_in: ticket ?? null,
    });
    if (error || !data)
      throw new AppError(
        "CONFLICT",
        "Periksa koneksi layar atau ulangi pemindaian.",
        409,
      );
    reply.header("Cache-Control", "no-store");
    return sendData(reply, req, data);
  });
  app.post("/v1/counter", options, async (req, reply) => {
    const ctx = req.tenantContext!,
      actor = requireUserPrincipal(req);
    const { op, num, expected, phone } = z
      .object({
        op: z.enum([
          "lookup",
          "match",
          "advance:pending",
          "advance:accepted",
          "advance:preparing",
          "advance:ready",
        ]),
        num: z.string().trim().min(1).max(100),
        phone: z.boolean().optional(),
        expected: z.string().uuid().optional(),
      })
      .strict()
      .parse(req.body);
    const { data, error } =
      op === "match"
        ? await app.supabase.rpc("counter_confirm", {
            t: ctx.tenant.id,
            b: ctx.branch!.id,
            a: actor.userId,
            num,
            expected: expected ?? null,
            show_phone: !!phone,
          })
        : await app.supabase.rpc("match_counter_order", {
            t: ctx.tenant.id,
            actor: actor.userId,
            branch: ctx.branch!.id,
            op,
            num,
            expected: expected ?? null,
          });
    if (error)
      throw new AppError(
        "CONFLICT",
        "Periksa nomor, cabang, status dan periode QRIS di kasir.",
        409,
      );
    reply.header("Cache-Control", "no-store");
    return sendData(reply, req, data);
  });
}
