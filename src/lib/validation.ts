import { z } from "zod";
import { RESERVED_SLUGS } from "@/lib/config";

const optionalString = z.preprocess(
  (value) => (value === null ? undefined : value),
  z
    .string()
    .trim()
    .transform((value) => (value === "" ? undefined : value))
    .optional(),
);

const optionalUuid = z.preprocess(
  (value) => {
    if (value === null) return undefined;
    if (typeof value === "string" && value.trim() === "") return undefined;
    return value;
  },
  z.string().trim().uuid("ID tidak valid.").optional(),
);

const booleanField = z
  .union([
    z.boolean(),
    z.literal("on"),
    z.literal("true"),
    z.literal("1"),
    z.literal("false"),
    z.literal("0"),
    z.null(),
  ])
  .transform((value) => value === true || value === "on" || value === "true" || value === "1")
  .optional()
  .default(false);

export const emailSchema = z.string().trim().toLowerCase().email("Email tidak valid.");

export const loginSchema = z.object({
  email: emailSchema,
  password: z.string().min(1, "Kata sandi wajib diisi."),
});

export const registerSchema = z
  .object({
    displayName: z.string().trim().min(2, "Nama minimal 2 karakter.").max(80),
    email: emailSchema,
    password: z.string().min(8, "Kata sandi minimal 8 karakter.").max(72),
    confirmPassword: z.string().min(8, "Konfirmasi kata sandi wajib diisi."),
  })
  .refine((data) => data.password === data.confirmPassword, {
    message: "Konfirmasi kata sandi tidak sama.",
    path: ["confirmPassword"],
  });

export const storeOnboardingSchema = z.object({
  name: z.string().trim().min(2, "Nama toko minimal 2 karakter.").max(80),
  slug: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, "Slug minimal 3 karakter.")
    .max(48)
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug hanya boleh huruf kecil, angka, dan tanda hubung.")
    .refine((value) => !RESERVED_SLUGS.includes(value), "Slug ini dicadangkan.")
    .optional()
    .or(z.literal("").transform(() => undefined)),
  description: optionalString,
});

export const categorySchema = z.object({
  id: optionalUuid,
  name: z.string().trim().min(1, "Nama kategori wajib diisi.").max(60),
  sortOrder: z.coerce.number().int().min(0).max(9999).default(0),
  isActive: booleanField,
});

export const productSchema = z.object({
  id: optionalUuid,
  name: z.string().trim().min(1, "Nama produk wajib diisi.").max(120),
  categoryId: optionalUuid,
  sku: z.string().trim().max(60).optional(),
  description: optionalString,
  priceIdr: z.coerce.number().int("Harga harus bilangan bulat.").min(0, "Harga tidak boleh negatif.").max(1_000_000_000),
  costIdr: z.coerce.number().int().min(0).max(1_000_000_000).default(0),
  trackStock: booleanField,
  stockQuantity: z.coerce.number().min(0).max(1_000_000).optional(),
  lowStockThreshold: z.coerce.number().int().min(0).max(1_000_000).optional(),
  isAvailable: booleanField,
  isFeatured: booleanField,
  sortOrder: z.coerce.number().int().min(0).max(9999).default(0),
});

export const productOptionSchema = z.object({
  productId: z.string().uuid(),
  name: z.string().trim().min(1, "Nama opsi wajib diisi.").max(60),
  isRequired: booleanField,
  maxSelect: z.coerce.number().int().min(1).max(10).default(1),
  sortOrder: z.coerce.number().int().min(0).max(999).default(0),
});

export const optionValueSchema = z.object({
  optionId: z.string().uuid(),
  name: z.string().trim().min(1, "Nama pilihan wajib diisi.").max(60),
  priceDeltaIdr: z.coerce.number().int().min(-1_000_000).max(1_000_000).default(0),
  isAvailable: booleanField,
  sortOrder: z.coerce.number().int().min(0).max(999).default(0),
});

export const branchSchema = z.object({
  id: optionalUuid,
  name: z.string().trim().min(1, "Nama cabang wajib diisi.").max(80),
  code: z.string().trim().max(20).optional(),
  address: optionalString,
  phone: z.string().trim().max(30).optional(),
  isActive: booleanField,
});

export const staffInviteSchema = z.object({
  email: emailSchema,
  displayName: z.string().trim().min(2, "Nama minimal 2 karakter.").max(80),
  role: z.enum(["tenant_admin", "cashier"]).default("cashier"),
  branchId: optionalUuid,
});

export const staffUpdateSchema = z.object({
  membershipId: z.string().uuid(),
  role: z.enum(["tenant_admin", "cashier"]),
  branchId: optionalUuid,
  isActive: booleanField,
});

export const customizationSchema = z.object({
  primaryColor: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, "Warna harus format hex, misalnya #0B1F44."),
  accentColor: z
    .string()
    .trim()
    .regex(/^#[0-9a-fA-F]{6}$/, "Warna harus format hex, misalnya #2563EB."),
  fontMode: z.enum(["default", "google", "custom"]),
  fontFamily: z.string().trim().max(80).optional(),
  customFontLicenseConfirmed: booleanField,
});

export const tenantSettingsSchema = z
  .object({
    name: z.string().trim().min(2, "Nama toko minimal 2 karakter.").max(80),
    description: z.string().trim().max(400).optional(),
    taxEnabled: booleanField,
    taxName: z.string().trim().min(1, "Nama pajak wajib diisi.").max(60).default("Pajak"),
    taxPercent: z.coerce.number().min(0).max(100),
    serviceChargeEnabled: booleanField,
    serviceChargeMode: z.enum(["percent", "amount"]).default("percent"),
    serviceChargeValue: z.coerce.number().min(0).max(1_000_000_000),
    serviceChargePercent: z.coerce.number().min(0).max(100).default(0),
    minOrderIdr: z.coerce.number().int().min(0).max(1_000_000_000),
    acceptOrders: booleanField,
    orderingEnabled: booleanField,
    openDays: z.array(z.coerce.number().int().min(1).max(7)).min(1, "Pilih minimal satu hari buka."),
    openTime: z.string().regex(/^\d{2}:\d{2}$/, "Format jam buka tidak valid."),
    closeTime: z.string().regex(/^\d{2}:\d{2}$/, "Format jam tutup tidak valid."),
    allowDineIn: booleanField,
    allowTakeaway: booleanField,
    allowPickup: booleanField,
    customerNameRequired: booleanField,
    customerPhoneRequired: booleanField,
    customerNotesEnabled: booleanField,
    cashierCanDiscount: booleanField,
    cashOrdersEnabled: booleanField,
    cashGeofenceRadiusM: z.coerce.number().int().min(50).max(5000).default(400),
    customerDisplayEnabled: booleanField,
    receiptFooter: z.string().trim().max(200).optional(),
    bankName: z.string().trim().max(60).optional(),
    bankAccountNumber: z.string().trim().max(40).optional(),
    bankAccountName: z.string().trim().max(80).optional(),
  })
  .refine((data) => data.allowDineIn || data.allowTakeaway || data.allowPickup, {
    message: "Pilih minimal satu jenis pesanan.",
    path: ["allowTakeaway"],
  });

export const expenseSchema = z.object({
  category: z.string().trim().min(1, "Kategori wajib diisi.").max(60),
  amountIdr: z.coerce.number().int().min(1, "Nominal harus lebih dari 0.").max(10_000_000_000),
  description: z.string().trim().max(240).optional(),
  entryDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal tidak valid.").optional(),
});

export const incomeSchema = z.object({
  category: z.string().trim().min(1, "Kategori wajib diisi.").max(60),
  amountIdr: z.coerce.number().int().min(1, "Nominal harus lebih dari 0.").max(10_000_000_000),
  description: z.string().trim().max(240).optional(),
});

export const reversalSchema = z.object({
  entryId: z.string().uuid(),
  reason: z.string().trim().min(3, "Alasan koreksi minimal 3 karakter.").max(200),
});

const orderItemSchema = z.object({
  productId: z.string().uuid(),
  quantity: z.number().int().min(1).max(100),
  optionValueIds: z.array(z.string().uuid()).max(20).default([]),
  notes: z.string().trim().max(200).optional(),
});

const discountSchema = z
  .object({
    type: z.enum(["amount", "percent"]),
    value: z.number().min(0).max(100_000_000),
  })
  .nullable()
  .optional();

export const publicOrderSchema = z
  .object({
    orderType: z.enum(["dine_in", "takeaway", "pickup"]),
    customerName: z.string().trim().min(1, "Nama wajib diisi.").max(80),
    customerContact: z.string().trim().max(80).optional(),
    notes: z.string().trim().max(300).optional(),
    paymentMethod: z.enum(["qris", "cash", "counter_qris","PERMATA","BRI","MANDIRI","BNI","BNC"]),
    location: z
      .object({
        latitude: z.number().finite().min(-90).max(90),
        longitude: z.number().finite().min(-180).max(180),
        accuracyM: z.number().finite().min(0).max(100_000),
        capturedAt: z.string().datetime({ offset: true }),
      })
      .optional(),
    items: z.array(orderItemSchema).min(1, "Pesanan masih kosong.").max(50),
    discount: discountSchema,
    idempotencyKey: z.string().uuid(),
    offlineQueuedAt: z
      .string()
      .datetime({ offset: true, message: "Waktu antrean offline tidak valid." })
      .optional(),
  })
  .superRefine((data, ctx) => {
    if (data.paymentMethod === "cash" && !data.location) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "Lokasi wajib diverifikasi untuk pembayaran tunai.",
        path: ["location"],
      });
    }
  });

export const posOrderSchema = z.object({
  branchId: z.string().uuid().nullable().optional(),
  orderType: z.enum(["dine_in", "takeaway", "pickup"]),
  customerName: z.string().trim().max(80).optional(),
  customerContact: z.string().trim().max(80).optional(),
  notes: z.string().trim().max(300).optional(),
  items: z.array(orderItemSchema).min(1, "Pesanan masih kosong.").max(50),
  discount: discountSchema,
  idempotencyKey: z.string().uuid(),
  payment: z.object({
    method: z.enum(["cash", "qris", "unpaid","BRI","BNI","BNC","MANDIRI","PERMATA"]),
    cashReceivedIdr: z.number().int().min(0).max(1_000_000_000).optional(),
  }),
});

export const orderStatusSchema = z.object({
  orderId: z.string().uuid(),
  status: z.enum(["pending", "accepted", "preparing", "ready", "completed", "cancelled"]),
  reason: z.preprocess(
    (value) => (value === null || value === "" ? undefined : value),
    z.string().trim().max(200).optional(),
  ),
});

export const confirmPaymentSchema = z.object({
  paymentId: z.string().uuid(),
  reference: z.string().trim().max(120).optional(),
});

export const planSchema = z.object({
  id: optionalUuid,
  code: z
    .string()
    .trim()
    .toLowerCase()
    .min(2)
    .max(30)
    .regex(/^[a-z0-9_-]+$/, "Kode hanya huruf kecil, angka, - dan _."),
  name: z.string().trim().min(2).max(60),
  description: z.string().trim().max(200).optional(),
  priceIdr: z.coerce.number().int().min(0).max(1_000_000_000),
  durationDays: z.coerce.number().int().min(1).max(3660),
  trialDays: z.coerce.number().int().min(0).max(365),
  maxBranches: z.coerce.number().int().min(0).max(1000).optional(),
  maxCashiers: z.coerce.number().int().min(0).max(10000).optional(),
  maxProducts: z.coerce.number().int().min(0).max(100000).optional(),
  isActive: booleanField,
  isPublic: booleanField,
  sortOrder: z.coerce.number().int().min(0).max(999).default(0),
});

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal tidak valid.");

export const promotionSchema = z
  .object({
    id: optionalUuid,
    code: z
      .string()
      .trim()
      .toUpperCase()
      .min(2, "Kode promosi minimal 2 karakter.")
      .max(30)
      .regex(/^[A-Z0-9_-]+$/, "Kode hanya huruf, angka, - dan _."),
    name: z.string().trim().min(2, "Nama promosi minimal 2 karakter.").max(80),
    bonusDays: z.coerce.number().int().min(1, "Bonus minimal 1 hari.").max(365),
    startsOn: isoDate,
    endsOn: z.preprocess(
      (value) => (value === null || value === "" ? undefined : value),
      isoDate.optional(),
    ),
    isActive: booleanField,
    maxRedemptions: z.coerce.number().int().min(0).max(1_000_000).default(0),
  })
  .refine((data) => !data.endsOn || data.endsOn >= data.startsOn, {
    message: "Tanggal berakhir harus setelah tanggal mulai.",
    path: ["endsOn"],
  });

export const licenseActivationSchema = z.object({
  tenantId: z.string().uuid(),
  planId: z.string().uuid(),
  startDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Tanggal mulai tidak valid."),
  months: z.coerce.number().int().min(1, "Minimal 1 bulan.").max(120),
  amountIdr: z.coerce.number().int().min(0).max(10_000_000_000),
  paymentReference: z.string().trim().max(120).optional(),
  note: z.string().trim().max(300).optional(),
  applyBonus: booleanField,
  promotionId: optionalUuid,
});

export const tenantStatusActionSchema = z.object({
  tenantId: z.string().uuid(),
  action: z.enum(["suspend", "reactivate", "block", "read_only"]),
  reason: z.string().trim().min(5, "Alasan minimal 5 karakter.").max(300),
});

export const platformSettingsSchema = z.object({
  trialDays: z.coerce.number().int().min(0).max(365),
  graceDays: z.coerce.number().int().min(0).max(365),
  bonusDays: z.coerce.number().int().min(0).max(365),
  bonusEnabled: booleanField,
  salesWhatsapp: z.string().trim().max(30).optional(),
  supportEmail: z.string().trim().email("Email dukungan tidak valid.").optional(),
});

export const platformExpenseSchema = z.object({
  category: z.string().trim().min(1).max(60),
  amountIdr: z.coerce.number().int().min(1).max(10_000_000_000),
  description: z.string().trim().max(240).optional(),
});

export const broadcastSchema = z.object({
  title: z.string().trim().min(3, "Judul minimal 3 karakter.").max(120),
  body: z.string().trim().min(3, "Isi pesan minimal 3 karakter.").max(2000),
  severity: z.enum(["info", "warning", "critical"]).default("info"),
  tenantId: optionalUuid,
  expiresOn: z.preprocess(
    (value) => (value === null || value === "" ? undefined : value),
    isoDate.optional(),
  ),
});

export const withdrawalRequestSchema = z.object({
  amountIdr: z.coerce
    .number()
    .int("Nominal harus bilangan bulat.")
    .min(50_000, "Minimum penarikan Rp50.000.")
    .max(1_000_000_000),
  bankName: z.string().trim().min(2, "Nama bank wajib diisi.").max(60),
  accountNumber: z
    .string()
    .trim()
    .regex(/^[0-9]{4,32}$/, "Nomor rekening harus 4-32 digit angka."),
  accountHolder: z.string().trim().min(2, "Nama pemilik rekening wajib diisi.").max(80),
  idempotencyKey: z.string().uuid(),
});

export const withdrawalReviewSchema = z.object({
  withdrawalId: z.string().uuid(),
  action: z.enum(["approve", "reject", "processing", "paid"]),
  note: z.preprocess(
    (value) => (value === null || value === "" ? undefined : value),
    z.string().trim().max(300).optional(),
  ),
  payoutReference: z.preprocess(
    (value) => (value === null || value === "" ? undefined : value),
    z.string().trim().max(120).optional(),
  ),
}).superRefine((value,ctx)=>{
  if(value.action==="paid" && !/^[A-Za-z0-9][A-Za-z0-9./_-]{3,119}$/.test(value.payoutReference??""))
    ctx.addIssue({code:"custom",path:["payoutReference"],message:"Masukkan referensi bank 4–120 karakter tanpa spasi."})
});

export const scannerDeviceSchema = z.object({
  deviceId: optionalUuid,
  deviceName: z.string().trim().min(2, "Nama perangkat minimal 2 karakter.").max(80),
  deviceType: z.enum(["phone_camera", "hid_scanner", "customer_display"]),
  branchId: optionalUuid,
});

export const scannerPairApiSchema = z.object({
  token: z.string().trim().min(20).max(200),
});

export const scannerScanApiSchema = z.object({
  payload: z.string().trim().min(1).max(2000),
});

export const scannerCashConfirmSchema = z.object({
  token: z.string().trim().min(20).max(500),
  action: z.enum(["preview", "confirm"]).default("preview"),
});

export const reportRangeSchema = z.object({
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
});

export function firstIssue(error: z.ZodError): string {
  return error.issues[0]?.message ?? "Data tidak valid.";
}

export function formDataToObject(formData: FormData): Record<string, unknown> {
  const result: Record<string, unknown> = {};
  for (const [key, value] of formData.entries()) {
    if (value instanceof File) continue;
    if (key.endsWith("[]")) {
      const arrayKey = key.slice(0, -2);
      const existing = result[arrayKey];
      if (Array.isArray(existing)) existing.push(value);
      else result[arrayKey] = [value];
    } else if (result[key] !== undefined) {
      const existing = result[key];
      result[key] = Array.isArray(existing) ? [...existing, value] : [existing, value];
    } else {
      result[key] = value;
    }
  }
  return result;
}
