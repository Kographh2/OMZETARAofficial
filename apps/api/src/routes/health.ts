import type { FastifyInstance } from "fastify";
import { sendData, sendError } from "../lib/respond";

export async function healthRoutes(app: FastifyInstance) {
  app.get("/health", async () => ({
    status: "ok",
    service: "omzetara-api",
    uptime_seconds: Math.round(process.uptime()),
  }));

  app.get("/health/live", async () => ({ status: "live" }));

  app.get("/health/ready", async (request, reply) => {
    try {
      const { error } = await app.supabase.from("tenants").select("id").limit(1);
      if (error) throw error;
      return sendData(reply, request, { status: "ready", database: "up" });
    } catch {
      return sendError(
        reply,
        request,
        "SERVICE_UNAVAILABLE",
        "Database tidak dapat dijangkau.",
        503,
      );
    }
  });
}
