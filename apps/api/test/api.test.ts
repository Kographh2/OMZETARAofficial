import { createHash, createHmac, randomBytes } from "node:crypto";
import { SignJWT } from "jose";
import * as binderpay from "../src/lib/binderpay";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { buildApp } from "../src/app";
import { parseEnv } from "../src/config/env";
import { mapRpcError } from "../src/lib/rpc";
import { verifyWebhookSignature } from "../src/lib/webhook";
import { FakeSupabase } from "./support/fake-supabase";

const digest = (value:string) => createHash("sha256").update(value).digest("hex");
const activeDevice = { tenant_id:"t1", branch_id:"b1", token_hash:digest("pos_test") };
const jwtSecret = "test_jwt_secret_32_chars_minimum";
const webhookSecret = "test_webhook_secret";
const rawEnv = {
  NODE_ENV: "test",
  API_PORT: "3001",
  API_CORS_ORIGINS: "",
  SUPABASE_URL: "https://test.supabase.co",
  SUPABASE_SERVICE_ROLE_KEY: "test-service-role",
  SUPABASE_JWT_SECRET: jwtSecret,
  WEBHOOK_SIGNATURE_SECRET: webhookSecret,
  WEBHOOK_TOLERANCE_SECONDS: "300",
  API_RATE_LIMIT_MAX: "10000",
  API_RATE_LIMIT_WINDOW_MS: "60000",
  API_LOG_LEVEL: "silent",
} as const;

const env = parseEnv(rawEnv);

const apps: Array<Awaited<ReturnType<typeof buildApp>>> = [];

async function makeApp(supabase: FakeSupabase, authClient?: unknown) {
  const app = await buildApp({ env, supabase: supabase as any, authClient: authClient as any });
  apps.push(app);
  return app;
}

function tokenFor(userId: string, email = "user@example.com") {
  return new SignJWT({ email })
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime("5m")
    .sign(new TextEncoder().encode(jwtSecret));
}

function fakeAuthClient() {
  return {
    auth: {
      signInWithPassword: async ({ email, password }: { email: string; password: string }) => {
        if (email === "cashier@example.com" && password === "cashier-pass") {
          return {
            data: {
              user: { id: "u1", email },
              session: {
                access_token: "access-1",
                refresh_token: "refresh-token-1",
                expires_at: 9999999999,
              },
            },
            error: null,
          };
        }
        return { data: { user: null, session: null }, error: { message: "Invalid login credentials" } };
      },
      refreshSession: async ({ refresh_token }: { refresh_token: string }) => {
        if (refresh_token === "refresh-token-1") {
          return {
            data: {
              user: { id: "u1", email: "cashier@example.com" },
              session: {
                access_token: "access-2",
                refresh_token: "refresh-token-2",
                expires_at: 9999999999,
              },
            },
            error: null,
          };
        }
        return { data: { user: null, session: null }, error: { message: "Invalid refresh token" } };
      },
    },
  } as any;
}

describe("OMZETARA API foundation", () => {
  beforeEach(() => {
    // apps are closed below.
  });

  afterEach(async () => {
    await Promise.all(apps.splice(0).map((app) => app.close()));
  });

  it("binds display pairing to a cashier device and never accepts client QR payloads", async () => {
    const db=new FakeSupabase({
      tenants:[{id:"t1",status:"active"}],
      branches:[{id:"b1",tenant_id:"t1",is_active:true}],
      tenant_memberships:[{tenant_id:"t1",user_id:"u1",role:"cashier",is_active:true}],
      staff_profiles:[{tenant_id:"t1",user_id:"u1",branch_id:"b1",is_active:true}],
      pos_live_tokens:[activeDevice],
    });
    const rpc=vi.spyOn(db,"rpc").mockResolvedValue({data:{state:"waiting"},error:null} as any);
    const app=await makeApp(db);
    const headers={authorization:"Bearer "+await tokenFor("u1"),"x-tenant-id":"t1","x-device-token":"pos_test"};
    const post=(payload:object,h=headers)=>app.inject({method:"POST",url:"/v1/monitors",headers:h,payload});
    expect((await post({action:"start"},{...headers,"x-device-token":"pos_bad"})).statusCode).toBe(403);
    expect((await post({action:"start",content:"untrusted"})).statusCode).toBeGreaterThanOrEqual(400);
    expect(rpc).not.toHaveBeenCalled();
    const result=await post({action:"start"});
    expect(result.statusCode).toBe(200);
    const {challenge,code,tv}=result.json().data;
    expect(tv).toMatch(/^[0-9A-F]{12}$/);
    expect(challenge).toBe(digest("tv:"+tv.toLowerCase()));
    expect(code).toMatch(/^(?=.*[A-Z])(?=.*[0-9])[A-Z0-9]{6}$/);
    expect(challenge).toMatch(/^[a-f0-9]{64}$/);
    expect(rpc).toHaveBeenCalledWith("qris_monitor_control",expect.objectContaining({
      p_actor:"u1",p_branch:"b1",p_tenant:"t1",p_device:digest("pos_test"),
      p_challenge:digest(challenge),p_code:digest(challenge+":"+code)
    }));
    expect((await post({action:"start",purpose:"queue"})).statusCode).toBe(200);
    expect(rpc).toHaveBeenLastCalledWith("qris_monitor_control",expect.objectContaining({p_action:"start_queue",p_payment:null}));
    expect((await post({action:"start",purpose:"qris"})).statusCode).toBe(200);
    expect(rpc).toHaveBeenLastCalledWith("qris_monitor_control",expect.objectContaining({p_action:"start"}));
  });

  it("only issues QRIS for the assigned branch and reuses an active reference", async () => {
    const orderId="56df417f-8970-4438-a155-ce96c2539f64";
    const splitId="56df417f-8970-4438-a155-ce96c2539f66";
    const other="56df417f-8970-4438-a155-ce96c2539f65";
    const db=new FakeSupabase({
      tenants:[{id:"t1",status:"active"}],
      branches:[{id:"b1",tenant_id:"t1",is_active:true}],
      tenant_memberships:[{tenant_id:"t1",user_id:"u1",role:"cashier",is_active:true}],
      staff_profiles:[{tenant_id:"t1",user_id:"u1",branch_id:"b1",is_active:true}],
      pos_live_tokens:[activeDevice],
      orders:[{id:splitId,tenant_id:"t1",branch_id:"b1",source:"pos",total_idr:15000,status:"pending"},
              {id:orderId,tenant_id:"t1",branch_id:"b1",total_idr:12000,status:"pending"},
              {id:other,tenant_id:"t1",branch_id:"b2",total_idr:20000,status:"pending"}],
    });
    const app=await makeApp(db);
    const headers={authorization:"Bearer "+await tokenFor("u1"),"x-tenant-id":"t1","x-device-token":"pos_test"};
    const post=(payload:object)=>app.inject({method:"POST",url:"/v1/payments/qris",headers,payload});
    vi.spyOn(binderpay,"getBinderPayConfig").mockReturnValue({
      environment:"sandbox",baseUrl:"https://api-sandbox.binderpay.id",partnerId:"demo",channelId:"QRIS",
      privateKey:"test",publicKey:"test"
    });
    const generate=vi.spyOn(binderpay,"createBinderPayQris").mockImplementation(async input=>({
      provider:"binderpay",providerReference:input.providerReference,status:"awaiting_customer",
      qrContent:"SANDBOX-ONLY",qrUrl:null,expiresAt:new Date(Date.now()+60000),
      providerAmountIdr:input.amountIdr,feeAmountIdr:0,contractId:null
    }));
    try {
      vi.stubEnv("BINDERPAY_MERCHANT_TENANT_ID","other");
      expect((await post({order_id:orderId})).statusCode).toBe(503);
      vi.stubEnv("BINDERPAY_MERCHANT_TENANT_ID","");
      const check=()=>app.inject({method:"GET",url:"/v1/payments/qris/availability",headers});
      expect((await check()).json().error.code).toBe("QRIS_BRANCH_DISABLED");
      db.seed("pos_branch_qris",[{tenant_id:"t2",branch_id:"b1",enabled:true},{tenant_id:"t1",branch_id:"b2",enabled:true}]);
      expect((await post({order_id:orderId})).statusCode).toBe(403);
      expect(generate).not.toHaveBeenCalled();
      db.seed("pos_branch_qris",[{tenant_id:"t1",branch_id:"b1",enabled:true}]);
      expect((await check()).statusCode).toBe(200);
      expect((await post({order_id:other})).statusCode).toBe(404);
      expect((await post({order_id:orderId,amount:1})).statusCode).toBe(422);
      const first=await post({order_id:orderId});
      expect(first.statusCode).toBe(201);
      expect(first.json().data).toMatchObject({orderId,amountIdr:12000,environment:"sandbox"});
      db.seed("pos_branch_qris",[{tenant_id:"t1",branch_id:"b1",enabled:false}]);
      expect((await check()).statusCode).toBe(403);
      expect((await post({order_id:orderId})).json().data).toEqual(first.json().data);
      expect(generate).toHaveBeenCalledTimes(1);
      const cash=await app.inject({method:"POST",url:"/v1/orders/"+orderId+"/pay-cash",headers,
        payload:{idempotency_key:"pay-12345",cash_received_idr:12000}});
      expect(cash.statusCode).toBe(409);
      db.seed("pos_branch_qris",[{tenant_id:"t1",branch_id:"b1",enabled:true}]);
      for(const bad of [0,-1,15000,14901,1000.5]){
        expect((await post({order_id:splitId,cash_portion_idr:bad})).statusCode).toBe(422)
      }
      const split=await post({order_id:splitId,cash_portion_idr:5000});
      expect(split.statusCode).toBe(201);
      expect(split.json().data).toMatchObject({amountIdr:10000,cashPortionIdr:5000});
      expect((await post({order_id:splitId})).json().data).toEqual(split.json().data);
      expect((await post({order_id:splitId,cash_portion_idr:2000})).statusCode).toBe(409);
      expect(generate).toHaveBeenCalledTimes(2);
      const wrong=await app.inject({method:"POST",url:"/v1/webhooks/payments/binderpay",payload:{}});
      expect(wrong.statusCode).toBe(404);
    } finally {
      vi.unstubAllEnvs();
      vi.restoreAllMocks();
    }
  });

  it("health endpoints respond without authentication", async () => {
    const app = await makeApp(new FakeSupabase({ tenants: [{ id: "t1" }] }));

    const health = await app.inject({ url: "/health" });
    expect(health.statusCode).toBe(200);
    expect(health.json().status).toBe("ok");

    const ready = await app.inject({ url: "/health/ready" });
    expect(ready.statusCode).toBe(200);
    expect(ready.json().data.database).toBe("up");
  });

  it("returns a sanitized 401 envelope when credentials are missing", async () => {
    const app = await makeApp(new FakeSupabase());

    const response = await app.inject({ url: "/v1/tenants/me" });
    expect(response.statusCode).toBe(401);
    expect(response.json().success).toBe(false);
    expect(response.json().error.code).toBe("UNAUTHORIZED");
  });

  it("enforces tenant membership for the requested tenant", async () => {
    const fake = new FakeSupabase({
      platform_admins: [],
      tenant_memberships: [
        { id: "m1", tenant_id: "t1", user_id: "u1", role: "tenant_admin", is_active: true },
      ],
      tenants: [
        { id: "t1", name: "Toko Satu", slug: "toko-satu", status: "active" },
        { id: "t2", name: "Toko Dua", slug: "toko-dua", status: "active" },
      ],
    });
    const app = await makeApp(fake);
    const token = await tokenFor("u1");

    const denied = await app.inject({
      url: "/v1/tenants/me",
      headers: { authorization: `Bearer ${token}`, "x-tenant-id": "t2" },
    });
    expect(denied.statusCode).toBe(403);
    expect(denied.json().error.code).toBe("FORBIDDEN");

    const allowed = await app.inject({
      url: "/v1/tenants/me",
      headers: { authorization: `Bearer ${token}`, "x-tenant-id": "t1" },
    });
    expect(allowed.statusCode).toBe(200);
    expect(allowed.json().data.tenant.id).toBe("t1");
  });

  it("restricts cashier data access to the assigned branch", async () => {
    const fake = new FakeSupabase({
      platform_admins: [],
      tenant_memberships: [
        { id: "m1", tenant_id: "t1", user_id: "u1", role: "cashier", is_active: true },
      ],
      pos_live_tokens: [activeDevice, {...activeDevice, branch_id:"b2", token_hash:digest("pos_other")}],
      staff_profiles: [{ tenant_id: "t1", user_id: "u1", branch_id: "b1", is_active: true }],
      tenants: [
        { id: "t1", name: "Toko Satu", slug: "toko-satu", status: "active" },
        { id: "t2", name: "Toko Dua", slug: "toko-dua", status: "active" },
      ],
      branches: [
        { id: "b1", tenant_id: "t1", name: "Cabang Satu", is_active: true },
        { id: "b2", tenant_id: "t1", name: "Cabang Dua", is_active: true },
      ],
      orders: [
        { id: "o1", tenant_id: "t1", branch_id: "b1", status: "pending" },
        { id: "o2", tenant_id: "t1", branch_id: "b2", status: "pending" },
      ],
      payments: [
        { id: "p1", tenant_id: "t1", order_id: "o1", status: "paid" },
        { id: "p2", tenant_id: "t1", order_id: "o2", status: "paid" },
      ],
    });
    const app = await makeApp(fake);
    const token = await tokenFor("u1");

    const permissions = await app.inject({
      url: "/v1/auth/permissions",
      headers: { authorization: `Bearer ${token}` },
    });
    expect(permissions.statusCode).toBe(200);
    expect(permissions.json().data.permissions).toContain("orders:read");

    for (const device of ["", "pos_other", "pos_revoked"]) {
      const denied = await app.inject({
        url: "/v1/orders",
        headers: { authorization: "Bearer "+token, "x-tenant-id":"t1", "x-device-token":device },
      });
      expect(denied.statusCode).toBe(403);
      expect(denied.json().error.code).toBe("DEVICE_REQUIRED");
    }
    const otherBranch = await app.inject({
      url: "/v1/orders?branch_id=b2",
      headers: { authorization: `Bearer ${token}`, "x-tenant-id": "t1", "x-device-token":"pos_test" },
    });
    expect(otherBranch.statusCode).toBe(403);

    const otherOrder = await app.inject({
      url: "/v1/orders/o2",
      headers: { authorization: `Bearer ${token}`, "x-tenant-id": "t1", "x-device-token":"pos_test" },
    });
    expect(otherOrder.statusCode).toBe(403);

    const ownOrder = await app.inject({
      url: "/v1/orders/o1",
      headers: { authorization: `Bearer ${token}`, "x-tenant-id": "t1", "x-device-token":"pos_test" },
    });
    expect(ownOrder.statusCode).toBe(200);

    const transactions = await app.inject({
      url: "/v1/transactions",
      headers: { authorization: `Bearer ${token}`, "x-tenant-id": "t1", "x-device-token":"pos_test" },
    });
    expect(transactions.statusCode).toBe(200);
    expect(transactions.json().data.transactions.map((row: { id: string }) => row.id)).toEqual(["p1"]);
  });

  it("restricts API management to platform super admins", async () => {
    const fake = new FakeSupabase({
      platform_admins: [{ user_id: "u2" }],
      tenant_memberships: [
        { id: "m1", tenant_id: "t1", user_id: "u1", role: "tenant_admin", is_active: true },
      ],
      api_request_logs: [],
    });
    const app = await makeApp(fake);

    const merchant = await app.inject({
      url: "/v1/admin/api/overview",
      headers: { authorization: `Bearer ${await tokenFor("u1")}` },
    });
    expect(merchant.statusCode).toBe(403);

    const admin = await app.inject({
      url: "/v1/admin/api/overview",
      headers: { authorization: `Bearer ${await tokenFor("u2")}` },
    });
    expect(admin.statusCode).toBe(200);
    expect(admin.json().data.window).toBe("24h");

    const permissions = await app.inject({
      url: "/v1/auth/permissions",
      headers: { authorization: `Bearer ${await tokenFor("u2")}` },
    });
    expect(permissions.statusCode).toBe(200);
    expect(permissions.json().data.permissions).toContain("platform.api.manage");
  });

  it("accepts scoped API credentials only for allowed tenants", async () => {
    const key = `omz_live_${randomBytes(24).toString("base64url")}`;
    const fake = new FakeSupabase({
      api_applications: [{ id: "app1", name: "POS Web", type: "pos_web", status: "active" }],
      api_credentials: [
        {
          id: "c1",
          application_id: "app1",
          name: "Production",
          key_hash: (await import("node:crypto")).createHash("sha256").update(key).digest("hex"),
          key_prefix: key.slice(0, 12),
          scopes: ["tenants:read"],
          allowed_tenant_ids: ["t1"],
          expires_at: null,
          revoked_at: null,
          last_used_at: null,
        },
      ],
      tenants: [
        { id: "t1", name: "Toko Satu", slug: "toko-satu", status: "active" },
        { id: "t2", name: "Toko Dua", slug: "toko-dua", status: "active" },
      ],
    });
    const app = await makeApp(fake);

    const denied = await app.inject({
      url: "/v1/tenants/me",
      headers: { "x-api-key": key, "x-tenant-id": "t2" },
    });
    expect(denied.statusCode).toBe(403);

    const allowed = await app.inject({
      url: "/v1/tenants/me",
      headers: { "x-api-key": key, "x-tenant-id": "t1" },
    });
    expect(allowed.statusCode).toBe(200);
  });

  it("enforces credential scopes and revocation", async () => {
    const key = `omz_live_${randomBytes(24).toString("base64url")}`;
    const hash = (await import("node:crypto")).createHash("sha256").update(key).digest("hex");
    const fake = new FakeSupabase({
      api_applications: [{ id: "app1", name: "POS Web", type: "pos_web", status: "active" }],
      api_credentials: [
        {
          id: "c1",
          application_id: "app1",
          name: "Read only",
          key_hash: hash,
          key_prefix: key.slice(0, 12),
          scopes: ["tenants:read"],
          allowed_tenant_ids: ["t1"],
          expires_at: null,
          revoked_at: null,
          last_used_at: null,
        },
      ],
      tenants: [
        { id: "t1", name: "Toko Satu", slug: "toko-satu", status: "active" },
        { id: "t2", name: "Toko Dua", slug: "toko-dua", status: "active" },
      ],
    });
    const app = await makeApp(fake);
    const headers = { "x-api-key": key, "x-tenant-id": "t1" };

    const allowed = await app.inject({ url: "/v1/tenants/me", headers });
    expect(allowed.statusCode).toBe(200);

    const write = await app.inject({
      url: "/v1/branches",
      method: "POST",
      headers: { ...headers, "content-type": "application/json" },
      payload: "{}",
    });
    expect(write.statusCode).toBe(403);

    fake.revokeCredential("c1");
    const revoked = await app.inject({ url: "/v1/tenants/me", headers });
    expect(revoked.statusCode).toBe(401);
  });

  it("supports device pairing approval, reconnect, and revocation", async () => {
    const fake = new FakeSupabase({
      platform_admins: [],
      tenant_memberships: [
        { id: "m2", tenant_id: "t1", user_id: "u2", role: "tenant_admin", is_active: true },
      ],
      tenants: [{ id: "t1", name: "Toko Satu", slug: "toko-satu", status: "active" }],
      branches: [{ id: "b1", tenant_id: "t1", name: "Cabang Satu", is_active: true }],
    });
    const app = await makeApp(fake);
    const admin = await tokenFor("u2");
    const adminHeaders = { authorization: `Bearer ${admin}`, "x-tenant-id": "t1", "x-branch-id": "b1" };

    const registered = await app.inject({
      method: "POST",
      url: "/v1/devices/register",
      headers: { ...adminHeaders, "content-type": "application/json" },
      payload: JSON.stringify({ name: "Display Toko", platform: "customer_display" }),
    });
    expect(registered.statusCode).toBe(201);
    expect(registered.json().data.device).not.toHaveProperty("token_hash");
    const deviceToken = registered.json().data.device_token as string;

    const pairing = await app.inject({
      method: "POST",
      url: "/v1/customer-displays/pairing-requests",
      headers: { "x-device-token": deviceToken },
    });
    expect(pairing.statusCode).toBe(201);
    const pairingId = pairing.json().data.pairing_id as string;
    const code = pairing.json().data.code as string;

    const approved = await app.inject({
      method: "POST",
      url: "/v1/customer-displays/approve",
      headers: { ...adminHeaders, "content-type": "application/json" },
      payload: JSON.stringify({ device_id: pairingId, code }),
    });
    expect(approved.statusCode).toBe(201);
    const sessionToken = approved.json().data.session_token as string;

    const reconnected = await app.inject({
      method: "POST",
      url: "/v1/customer-displays/reconnect",
      headers: { "x-device-token": sessionToken },
    });
    expect(reconnected.statusCode).toBe(200);

    const revoked = await app.inject({
      method: "DELETE",
      url: `/v1/customer-displays/${pairingId}/revoke`,
      headers: adminHeaders,
    });
    expect(revoked.statusCode).toBe(200);

    const rejected = await app.inject({
      method: "POST",
      url: "/v1/customer-displays/reconnect",
      headers: { "x-device-token": sessionToken },
    });
    expect(rejected.statusCode).toBe(401);
  });

  it("rotates credentials and invalidates the old key", async () => {
    const oldKey = `omz_live_${randomBytes(24).toString("base64url")}`;
    const oldHash = (await import("node:crypto")).createHash("sha256").update(oldKey).digest("hex");
    const fake = new FakeSupabase({
      platform_admins: [{ user_id: "u2" }],
      api_applications: [{ id: "app1", name: "POS Web", type: "pos_web", status: "active" }],
      api_credentials: [
        {
          id: "c1",
          application_id: "app1",
          name: "Production",
          key_hash: oldHash,
          key_prefix: oldKey.slice(0, 12),
          scopes: ["tenants:read"],
          allowed_tenant_ids: ["t1"],
          expires_at: null,
          revoked_at: null,
          last_used_at: null,
        },
      ],
      tenants: [
        { id: "t1", name: "Toko Satu", slug: "toko-satu", status: "active" },
        { id: "t2", name: "Toko Dua", slug: "toko-dua", status: "active" },
      ],
    });
    const app = await makeApp(fake);

    const rotated = await app.inject({
      method: "POST",
      url: "/v1/admin/api/credentials/c1/rotate",
      headers: { authorization: `Bearer ${await tokenFor("u2")}` },
    });
    expect(rotated.statusCode).toBe(201);
    const newKey = rotated.json().data.api_key as string;
    expect(newKey).not.toBe(oldKey);

    const oldDenied = await app.inject({
      url: "/v1/tenants/me",
      headers: { "x-api-key": oldKey, "x-tenant-id": "t1" },
    });
    expect(oldDenied.statusCode).toBe(401);

    const newAllowed = await app.inject({
      url: "/v1/tenants/me",
      headers: { "x-api-key": newKey, "x-tenant-id": "t1" },
    });
    expect(newAllowed.statusCode).toBe(200);
  });

  it("verifies webhook signatures and rejects duplicates idempotently", async () => {
    const fake = new FakeSupabase({
      payment_webhook_events: [],
      payments: [],
    });
    const app = await makeApp(fake);
    const raw = JSON.stringify({
      id: "evt_1",
      status: "paid",
      provider_reference: "ref_1",
      order_id: "order_1",
    });
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = createHmac("sha256", webhookSecret)
      .update(`${timestamp}.${raw}`)
      .digest("hex");

    const headers = {
      "content-type": "application/json",
      "x-signature": signature,
      "x-timestamp": timestamp,
    };

    const invalid = await app.inject({
      method: "POST",
      url: "/v1/webhooks/payments/test-provider",
      headers: { ...headers, "x-signature": "deadbeef" },
      payload: raw,
    });
    expect(invalid.statusCode).toBe(401);

    const first = await app.inject({
      method: "POST",
      url: "/v1/webhooks/payments/test-provider",
      headers,
      payload: raw,
    });
    expect(first.statusCode).toBe(200);
    expect(first.json().data.processed).toBe(false);

    const duplicate = await app.inject({
      method: "POST",
      url: "/v1/webhooks/payments/test-provider",
      headers,
      payload: raw,
    });
    expect(duplicate.statusCode).toBe(200);
    expect(duplicate.json().data.duplicate).toBe(true);
  });

  it("returns 429 when the rate limit is exceeded", async () => {
    const limitedEnv = parseEnv({
      ...rawEnv,
      API_RATE_LIMIT_MAX: "2",
      API_RATE_LIMIT_WINDOW_MS: "60000",
    });
    const app = await buildApp({ env: limitedEnv, supabase: new FakeSupabase() as any });

    const first = await app.inject({ url: "/v1/tenants/me" });
    const second = await app.inject({ url: "/v1/tenants/me" });
    const third = await app.inject({ url: "/v1/tenants/me" });

    expect(first.statusCode).toBe(401);
    expect(second.statusCode).toBe(401);
    expect(third.statusCode).toBe(429);
    expect(third.json().error.code).toBe("RATE_LIMITED");
  });

  it("logs in and refreshes through the Supabase auth client", async () => {
    const app = await makeApp(new FakeSupabase(), fakeAuthClient());

    const login = await app.inject({
      method: "POST",
      url: "/v1/auth/login",
      payload: { email: "cashier@example.com", password: "cashier-pass" },
    });
    expect(login.statusCode).toBe(200);
    expect(login.json().data.access_token).toBe("access-1");
    expect(login.json().data.refresh_token).toBe("refresh-token-1");

    const invalid = await app.inject({
      method: "POST",
      url: "/v1/auth/login",
      payload: { email: "cashier@example.com", password: "wrong" },
    });
    expect(invalid.statusCode).toBe(401);
    expect(invalid.json().error.code).toBe("INVALID_CREDENTIALS");

    const refresh = await app.inject({
      method: "POST",
      url: "/v1/auth/refresh",
      payload: { refresh_token: "refresh-token-1" },
    });
    expect(refresh.statusCode).toBe(200);
    expect(refresh.json().data.access_token).toBe("access-2");
  });

  it("returns the cashier's assigned branch in tenant context", async () => {
    const fake = new FakeSupabase({
      platform_admins: [],
      tenant_memberships: [
        { id: "m1", tenant_id: "t1", user_id: "u1", role: "cashier", is_active: true },
      ],
      pos_live_tokens: [activeDevice, {...activeDevice, branch_id:"b2", token_hash:digest("pos_other")}],
      staff_profiles: [{ tenant_id: "t1", user_id: "u1", branch_id: "b1", is_active: true }],
      tenants: [{ id: "t1", name: "Toko Satu", slug: "toko-satu", status: "active" }],
      branches: [{ id: "b1", tenant_id: "t1", name: "Cabang Satu", is_active: true }],
    });
    const app = await makeApp(fake);
        const token = await tokenFor("u1");

        const response = await app.inject({
              url: "/v1/cashier/me",
              headers: { authorization: `Bearer ${token}`, "x-tenant-id": "t1", "x-device-token":"pos_test" },
            });

            expect(response.statusCode).toBe(200);
                expect(response.json().data.branch.id).toBe("b1");
          });

  it("settles a cash payment for an unpaid order", async () => {
    const fake = new FakeSupabase({
          tenants: [{ id: "t1", name: "Toko Satu", slug: "toko-satu", status: "active" }],
          branches: [{ id: "b1", tenant_id: "t1", name: "Cabang Satu", is_active: true }],
          tenant_memberships: [
            { id: "m1", tenant_id: "t1", user_id: "u1", role: "cashier", is_active: true },
          ],
          pos_live_tokens: [activeDevice, {...activeDevice, branch_id:"b2", token_hash:digest("pos_other")}],
      staff_profiles: [{ tenant_id: "t1", user_id: "u1", branch_id: "b1", is_active: true }],
          orders: [
        {
          id: "o1",
          tenant_id: "t1",
          branch_id: "b1",
          order_number: "ORD-100",
          status: "pending",
          paid_at: null,
          total_idr: 25000,
          subtotal_idr: 25000,
          discount_idr: 0,
          tax_idr: 0,
          service_idr: 0,
          platform_fee_idr: 0,
          customer_name: null,
          notes: null,
          created_at: new Date().toISOString(),
        },
      ],
      order_items: [
        { id: "oi1", tenant_id:"t1", order_id: "o1", product_id: "p1", quantity: 1, unit_price_idr: 25000, total_idr: 25000 },
      ],
      payments: [],
    });
    const app = await makeApp(fake);
    const token = await tokenFor("u1");

    const short = await app.inject({
      method:"POST", url:"/v1/orders/o1/pay-cash",
      headers: {authorization: "Bearer "+token,"x-tenant-id":"t1","x-device-token":"pos_test"},
      payload:{idempotency_key:"pay-cash-1",cash_received_idr:100}
    });
    expect(short.statusCode).toBe(422);
    const response = await app.inject({
      method: "POST",
      url: "/v1/orders/o1/pay-cash",
      headers: { authorization: `Bearer ${token}`, "x-tenant-id": "t1", "x-device-token":"pos_test" },
      payload: { idempotency_key: "pay-cash-1", cash_received_idr: 30000 },
    });

    expect(response.statusCode).toBe(200);
    expect(response.json().data.order.paid_at).toBeTruthy();
    expect(response.json().data.items[0].id).toBe("oi1");
    expect(response.json().data.payments[0].status).toBe("paid");
    expect(response.json().data.payments[0].payment_method).toBe("cash");
  });

  it("maps RPC errors without leaking database details", () => {
    expect(mapRpcError({ code: "P0001", message: "PRODUCT_UNAVAILABLE" }).status).toBe(409);
    expect(mapRpcError({ code: "23505", message: "duplicate key" }).code).toBe("CONFLICT");
    expect(mapRpcError({ code: "XX000", message: "internal secret detail" }).status).toBe(500);
  });

  it("checks webhook timestamps and signatures", () => {
    const raw = "{\"ok\":true}";
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = createHmac("sha256", webhookSecret).update(`${timestamp}.${raw}`).digest("hex");

    expect(verifyWebhookSignature(raw, timestamp, signature, webhookSecret, 300)).toBe(true);
    expect(verifyWebhookSignature(raw, timestamp, "bad", webhookSecret, 300)).toBe(false);
    expect(
      verifyWebhookSignature(raw, String(Number(timestamp) - 10_000), signature, webhookSecret, 300),
    ).toBe(false);
  });
});

it("activates once on the intended platform and rejects replay", async () => {
  const app = await makeApp(new FakeSupabase({
    pos_installations: [{id:"i1", platform:"tablet", pin_hash:digest("12345678")}],
  }));
  const activate = (platform:string) => app.inject({
    method:"POST",url:"/v1/installations/activate",payload:{platform,pin:"12345678"}
  });
  expect((await activate("desktop")).statusCode).toBe(403);
  const success = await activate("tablet");
  expect(success.json().data.token).toMatch(/^pos_[a-f0-9]{64}$/);
  expect((await activate("tablet")).statusCode).toBe(403);
});
