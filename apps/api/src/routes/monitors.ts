import { createHash, randomBytes, randomInt } from "node:crypto";
import type { FastifyInstance } from "fastify";
import { z } from "zod";
import { auth, requireUserPrincipal } from "../lib/auth/middleware";
import { AppError } from "../lib/errors";
import { sendData } from "../lib/respond";

export function monitorCode() {
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let code;
  do {
    code = Array.from(
      { length: 6 },
      () => alphabet[randomInt(alphabet.length)],
    ).join("");
  } while (!/[A-Z]/.test(code) || !/[0-9]/.test(code));
  return code;
}

const input = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("start"),
      purpose: z.enum(["queue", "qris"]).optional(),
    })
    .strict(),
  z.object({ action: z.literal("stop"), id: z.string().uuid() }).strict(),
  z
    .object({
      action: z.literal("sync"),
      id: z.string().uuid(),
      payment: z.string().uuid().nullable(),
      revision: z.number().int().positive().safe(),
    })
    .strict(),
]);
const hash = (s: string) => createHash("sha256").update(s).digest("hex");

export async function monitorRoutes(app: FastifyInstance) {
  app.post(
    "/v1/queue",
    {
      preHandler: auth({
        tenant: true,
        branch: true,
        permission: "orders:write",
        write: true,
      }),
      config: { rateLimit: { max: 90, timeWindow: 60000 } },
    },
    async (req, reply) => {
      const actor = requireUserPrincipal(req);
      const ctx = req.tenantContext!;
      const { action, id } = z
        .object({
          action: z.enum(["read", "call", "finish"]),
          id: z.string().uuid().nullable(),
        })
        .strict()
        .parse(req.body);
      const { data, error } = await app.supabase.rpc("queue_control", {
        p_actor: actor.userId,
        p_tenant: ctx.tenant.id,
        p_branch: ctx.branch!.id,
        p_id: id,
        p_action: action,
      });
      reply.header("Cache-Control", "no-store");
      if (error)
        throw new AppError("DATABASE_ERROR", "Periksa layanan antrean.", 503);
      return sendData(reply, req, { board: data });
    },
  );
  app.post(
    "/v1/monitors",
    {
      preHandler: auth({
        tenant: true,
        branch: true,
        permission: "payments:read",
        write: true,
      }),
      config: { rateLimit: { max: 60, timeWindow: 60000 } },
    },
    async (req, reply) => {
      const actor = requireUserPrincipal(req);
      const ctx = req.tenantContext!;
      const device = req.headers["x-device-token"];
      if (typeof device !== "string" || !device.startsWith("pos_"))
        throw new AppError(
          "DEVICE_REQUIRED",
          "Aktivasi perangkat diperlukan.",
          403,
        );
      const body = input.parse(req.body);
      const tv = randomBytes(6).toString("hex");
      const ticket =
        body.action === "start"
          ? {
              tv: tv.toUpperCase(),
              challenge: hash("tv:" + tv),
              code: monitorCode(),
            }
          : null;
      const { data, error } = await app.supabase.rpc("qris_monitor_control", {
        p_actor: actor.userId,
        p_tenant: ctx.tenant.id,
        p_branch: ctx.branch!.id,
        p_device: hash(device),
        p_action:
          body.action === "start" && body.purpose === "queue"
            ? "start_queue"
            : body.action,
        p_id: body.action === "start" ? null : body.id,
        p_challenge: ticket ? hash(ticket.challenge) : null,
        p_code: ticket ? hash(ticket.challenge + ":" + ticket.code) : null,
        p_payment: body.action === "sync" ? body.payment : null,
        p_revision: body.action === "sync" ? body.revision : 0,
      });
      reply.header("Cache-Control", "no-store");
      if (error)
        throw new AppError(
          "DATABASE_ERROR",
          "Layanan Monitor 2 belum tersedia.",
          503,
        );
      if (data?.state === "disabled")
        throw new AppError(
          "FORBIDDEN",
          "Periksa aktivasi perangkat dan pengaturan layar pelanggan.",
          403,
        );
      if (!data)
        throw new AppError("NOT_FOUND", "Sesi berakhir. Buat QR baru.", 410);
      return sendData(reply, req, { ...data, ...ticket });
    },
  );
}
