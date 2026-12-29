import { describe, expect, it } from "vitest";
import {
  branchSchema,
  broadcastSchema,
  categorySchema,
  loginSchema,
  orderStatusSchema,
  planSchema,
  productSchema,
  promotionSchema,
  publicOrderSchema,
  scannerDeviceSchema,
  staffInviteSchema,
  storeOnboardingSchema,
  withdrawalRequestSchema,
  withdrawalReviewSchema,
} from "@/lib/validation";

describe("storeOnboardingSchema", () => {
  it("rejects reserved slugs", () => {
    const result = storeOnboardingSchema.safeParse({ name: "Toko Saya", slug: "super-admin" });
    expect(result.success).toBe(false);
  });

  it("accepts a valid lowercase slug and omits an empty one", () => {
    expect(storeOnboardingSchema.safeParse({ name: "Toko Saya", slug: "toko-saya" }).success).toBe(true);
    const empty = storeOnboardingSchema.parse({ name: "Toko Saya", slug: "" });
    expect(empty.slug).toBeUndefined();
  });

  it("rejects slugs with invalid characters or too short values", () => {
    expect(storeOnboardingSchema.safeParse({ name: "Toko", slug: "ab" }).success).toBe(false);
    expect(storeOnboardingSchema.safeParse({ name: "Toko", slug: "toko_saya" }).success).toBe(false);
  });
});

describe("productSchema", () => {
  it("requires integer rupiah prices", () => {
    const base = {
      name: "Kopi",
      priceIdr: 15_000,
      costIdr: 7_500,
      trackStock: false,
      isAvailable: true,
      isFeatured: false,
    };
    expect(productSchema.safeParse(base).success).toBe(true);
    expect(productSchema.safeParse({ ...base, priceIdr: 15_000.5 }).success).toBe(false);
    expect(productSchema.safeParse({ ...base, priceIdr: -1 }).success).toBe(false);
  });
});

describe("promotionSchema", () => {
  const base = {
    code: "bonus2",
    name: "Bonus pembelian",
    bonusDays: 60,
    startsOn: "2026-01-01",
    endsOn: "",
    isActive: true,
    maxRedemptions: 0,
  };

  it("normalizes the code and treats zero redemptions as unlimited", () => {
    const parsed = promotionSchema.parse(base);
    expect(parsed.code).toBe("BONUS2");
    expect(parsed.endsOn).toBeUndefined();
    expect(parsed.maxRedemptions).toBe(0);
  });

  it("rejects an end date before the start date", () => {
    expect(promotionSchema.safeParse({ ...base, endsOn: "2025-12-31" }).success).toBe(false);
  });
});

describe("form null normalization", () => {
  it("accepts missing create IDs and unchecked checkboxes", () => {
    const category = categorySchema.parse({
      id: null,
      name: "Kopi",
      sortOrder: 0,
      isActive: null,
    });
    expect(category.id).toBeUndefined();
    expect(category.isActive).toBe(false);

    const device = scannerDeviceSchema.parse({
      deviceId: null,
      deviceName: "Ponsel kasir",
      deviceType: "phone_camera",
      branchId: null,
    });
    expect(device.deviceId).toBeUndefined();
    expect(device.branchId).toBeUndefined();

    const product = productSchema.parse({
      id: null,
      name: "Kopi",
      categoryId: null,
      sku: "",
      description: "",
      priceIdr: "15000",
      costIdr: 0,
      trackStock: null,
      stockQuantity: 0,
      lowStockThreshold: 5,
      isAvailable: null,
      isFeatured: null,
      sortOrder: 0,
    });
    expect(product.id).toBeUndefined();
    expect(product.isAvailable).toBe(false);

    const branch = branchSchema.parse({
      id: null,
      name: "Pusat",
      code: "",
      address: "",
      phone: "",
      isActive: null,
    });
    expect(branch.id).toBeUndefined();
    expect(branch.isActive).toBe(false);

    const plan = planSchema.parse({
      id: null,
      code: "starter",
      name: "Starter",
      description: "",
      priceIdr: "79000",
      durationDays: "30",
      trialDays: "90",
      isActive: null,
      isPublic: "on",
      sortOrder: "0",
    });
    expect(plan.id).toBeUndefined();
    expect(plan.isActive).toBe(false);

    const transition = orderStatusSchema.parse({
      orderId: "00000000-0000-4000-8000-000000000000",
      status: "accepted",
      reason: null,
    });
    expect(transition.reason).toBeUndefined();
  });
});

describe("loginSchema", () => {
  it("normalizes email casing and whitespace", () => {
    const parsed = loginSchema.parse({ email: "  Admin@Example.COM ", password: "rahasia" });
    expect(parsed.email).toBe("admin@example.com");
  });
});

describe("broadcastSchema", () => {
  it("defaults severity to info and trims the message", () => {
    const parsed = broadcastSchema.parse({
      title: "  Pemeliharaan  ",
      body: "  Sistem akan diperbarui pukul 23.00.  ",
    });
    expect(parsed.title).toBe("Pemeliharaan");
    expect(parsed.body).toBe("Sistem akan diperbarui pukul 23.00.");
    expect(parsed.severity).toBe("info");
    expect(parsed.tenantId).toBeUndefined();
    expect(parsed.expiresOn).toBeUndefined();
  });

  it("rejects short titles and bodies", () => {
    expect(broadcastSchema.safeParse({ title: "Hi", body: "Pesan" }).success).toBe(false);
    expect(broadcastSchema.safeParse({ title: "Judul", body: "Hi" }).success).toBe(false);
  });
});

describe("withdrawalRequestSchema", () => {
  const base = {
    amountIdr: "50000",
    bankName: "BCA",
    accountNumber: "1234567890",
    accountHolder: "Toko Sari",
    idempotencyKey: "00000000-0000-4000-8000-000000000003",
  };

  it("accepts the Rp50.000 minimum and coerces the amount", () => {
    const parsed = withdrawalRequestSchema.parse(base);
    expect(parsed.amountIdr).toBe(50_000);
    expect(parsed.accountNumber).toBe("1234567890");
  });

  it("rejects amounts below the minimum, decimals, and non-digit accounts", () => {
    expect(withdrawalRequestSchema.safeParse({ ...base, amountIdr: "49999" }).success).toBe(false);
    expect(withdrawalRequestSchema.safeParse({ ...base, amountIdr: "50000.5" }).success).toBe(false);
    expect(withdrawalRequestSchema.safeParse({ ...base, accountNumber: "BCA-123" }).success).toBe(false);
  });
});

describe("withdrawalReviewSchema", () => {
  it("rejects paid reviews without a bank reference", () => {
    expect(withdrawalReviewSchema.safeParse({withdrawalId:"00000000-0000-4000-8000-000000000004",action:"paid"}).success).toBe(false);
  });
  it("accepts a paid review with a bank reference", () => {
    const parsed = withdrawalReviewSchema.parse({
      withdrawalId: "00000000-0000-4000-8000-000000000004",
      action: "paid",
      payoutReference: "TRF-2026-001",
      note: "",
    });
    expect(parsed.payoutReference).toBe("TRF-2026-001");
    expect(parsed.note).toBeUndefined();
  });

  it("rejects unknown review actions", () => {
    expect(
      withdrawalReviewSchema.safeParse({
        withdrawalId: "00000000-0000-4000-8000-000000000004",
        action: "refund",
      }).success,
    ).toBe(false);
  });
});

describe("publicOrderSchema", () => {
  const base = {
    orderType: "takeaway",
    customerName: "Pelanggan",
    paymentMethod: "cash",
    location: {
      latitude: -6.2,
      longitude: 106.816666,
      accuracyM: 20,
      capturedAt: "2026-06-15T00:00:00.000Z",
    },
    items: [
      {
        productId: "00000000-0000-4000-8000-000000000001",
        quantity: 1,
        optionValueIds: [],
      },
    ],
    idempotencyKey: "00000000-0000-4000-8000-000000000002",
  };

  it("requires a location for online cash orders", () => {
    expect(publicOrderSchema.safeParse(base).success).toBe(true);
    const { location: _location, ...withoutLocation } = base;
    expect(publicOrderSchema.safeParse(withoutLocation).success).toBe(false);
  });

  it("accepts an offline queue timestamp and rejects malformed timestamps", () => {
    expect(
      publicOrderSchema.safeParse({ ...base, offlineQueuedAt: "2026-06-15T00:00:00.000Z" }).success,
    ).toBe(true);
    expect(publicOrderSchema.safeParse({ ...base, offlineQueuedAt: "kemarin" }).success).toBe(false);
  });
});

describe("staffInviteSchema pick for recovery", () => {
  const recoverySchema = staffInviteSchema.pick({ email: true, role: true });

  it("recovers without a display name and defaults the role to cashier", () => {
    const result = recoverySchema.safeParse({ email: "Staf@Contoh.id", role: undefined });
    expect(result.success).toBe(true);
    if (result.success) {
      expect(result.data.email).toBe("staf@contoh.id");
      expect(result.data.role).toBe("cashier");
    }
  });

  it("accepts an explicit role", () => {
    const result = recoverySchema.safeParse({ email: "staf@contoh.id", role: "tenant_admin" });
    expect(result.success).toBe(true);
    if (result.success) expect(result.data.role).toBe("tenant_admin");
  });

  it("rejects an invalid email", () => {
    expect(recoverySchema.safeParse({ email: "bukan-email", role: "cashier" }).success).toBe(false);
  });
});
