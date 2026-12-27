import type { FastifyInstance, FastifyRequest } from "fastify";
import { z } from "zod";
import { auth, requireUserPrincipal } from "../lib/auth/middleware";
import { AppError } from "../lib/errors";
import { sendData } from "../lib/respond";
import { invokeRpc } from "../lib/rpc";

const money = z.number().int().min(0).max(Number.MAX_SAFE_INTEGER);
const id = z.string().uuid();
export const operationSchema = z.discriminatedUnion("action", [
  z.object({ action: z.literal("open"), id, amount: money }).strict(),
  z
    .object({
      action: z.literal("close"),
      id,
      amount: money,
      expected: money,
      note: z.string().trim().max(500),
    })
    .strict(),
  z
    .object({
      action: z.literal("advance"),
      id,
      status: z.enum(["pending", "accepted", "preparing", "ready"]),
    })
    .strict(),
]);

export async function operationsRoutes(app: FastifyInstance) {
  async function run(
    request: FastifyRequest,
    input?: z.infer<typeof operationSchema>,
  ) {
    const { userId } = requireUserPrincipal(request);
    const context = request.tenantContext!;
    if (
      !context.branch ||
      !["tenant_admin", "cashier"].includes(String(context.role))
    ) {
      throw new AppError("FORBIDDEN", "Akses cabang ditolak.", 403);
    }
    const result = await invokeRpc<{ conflict?: string }>(
      app.supabase,
      "pos_operations",
      {
        t: context.tenant.id,
        b: context.branch.id,
        actor: userId,
        cmd: input ?? {},
      },
    );
    if (result.conflict) throw new AppError("CONFLICT", result.conflict, 409);
    return result;
  }
  app.get(
    "/v1/operations",
    {
      preHandler: auth({
        tenant: true,
        branch: true,
        permission: "orders:read",
      }),
    },
    async (req, reply) => {
      reply.header("Cache-Control", "no-store");
      return sendData(reply, req, await run(req));
    },
  );
  app.post(
    "/v1/operations",
    {
      preHandler: auth({
        tenant: true,
        branch: true,
        permission: "orders:write",
        write: true,
      }),
    },
    async (req, reply) =>
      sendData(reply, req, await run(req, operationSchema.parse(req.body))),
  );
}
