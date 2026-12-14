import { describe, expect, it } from "vitest";
import { handleApiRequest } from "./api-server";

// Dummy credentials keep the adapter test isolated from any Supabase project.
process.env.SUPABASE_URL = "https://example.invalid/supabase";
process.env.SUPABASE_SERVICE_ROLE_KEY = "dummy-service-role-key-for-tests";
process.env.SUPABASE_JWT_SECRET = "dummy-jwt-secret-for-tests";

describe("API adapter (Fastify di Next route handler)", () => {
  it("/health merespons JSON", async () => {
    const response = await handleApiRequest(
      new Request("https://api.omzetara.biz.id/health"),
    );

    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toContain("application/json");
    expect(response.headers.get("cache-control")).toBe("no-store");

    const payload = (await response.json()) as {
      status?: string;
      data?: { status?: string };
    };
    expect(payload.status ?? payload.data?.status).toBe("ok");
  });

  it("endpoint terproteksi merespons JSON 401, bukan HTML", async () => {
    const response = await handleApiRequest(
      new Request("https://api.omzetara.biz.id/v1/admin/api/overview"),
    );

    expect(response.status).toBe(401);
    expect(response.headers.get("content-type")).toContain("application/json");

    const payload = (await response.json()) as {
      success: boolean;
      error?: { code?: string };
    };
    expect(payload.success).toBe(false);
    expect(payload.error?.code).toBe("UNAUTHORIZED");
  });

  it("path tidak dikenal merespons JSON 404", async () => {
    const response = await handleApiRequest(
      new Request("https://api.omzetara.biz.id/v1/bukan-endpoint"),
    );

    expect(response.status).toBe(404);
    expect(response.headers.get("content-type")).toContain("application/json");

    const payload = (await response.json()) as { success: boolean; error?: { code?: string } };
    expect(payload.success).toBe(false);
    expect(payload.error?.code).toBe("RESOURCE_NOT_FOUND");
  });
});