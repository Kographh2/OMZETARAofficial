import type { License, LicenseStatus, TenantAccess, TenantStatus } from "@/lib/types";
import { addDays, addMonths } from "@/lib/utils";

const DAY_MS = 24 * 60 * 60 * 1000;

export interface AccessInput {
  tenantStatus: TenantStatus;
  license: Pick<License, "status" | "expires_at" | "bonus_days"> | null;
  planCode?: string | null;
  planName?: string | null;
  now?: Date;
  graceDays: number;
}

export function computeTenantAccess(input: AccessInput): TenantAccess {
  const now = input.now ?? new Date();
  const license = input.license;
  const base = {
    daysLeft: null as number | null,
    expiresAt: license?.expires_at ?? null,
    licenseStatus: (license?.status ?? null) as LicenseStatus | null,
    planCode: input.planCode ?? null,
    planName: input.planName ?? null,
  };

  if (input.tenantStatus === "blocked" || input.tenantStatus === "closed") {
    return {
      ...base,
      state: "blocked",
      canWrite: false,
      canOrder: false,
      message: "Akun toko diblokir atau ditutup. Hubungi dukungan OMZETARA.",
    };
  }
  if (input.tenantStatus === "suspended") {
    return {
      ...base,
      state: "suspended",
      canWrite: false,
      canOrder: false,
      message: "Akun toko sedang ditangguhkan. Hubungi dukungan untuk peninjauan.",
    };
  }
  if (input.tenantStatus === "read_only") {
    return {
      ...base,
      state: "read_only",
      canWrite: false,
      canOrder: false,
      message: "Masa lisensi telah berakhir. Data tetap dapat dilihat, tetapi perubahan dinonaktifkan.",
    };
  }
  if (!license) {
    return {
      ...base,
      state: "unavailable",
      canWrite: false,
      canOrder: false,
      message: "Lisensi belum tersedia. Hubungi dukungan OMZETARA.",
    };
  }
  if (license.status === "revoked") {
    return {
      ...base,
      state: "blocked",
      canWrite: false,
      canOrder: false,
      message: "Lisensi dicabut. Hubungi dukungan OMZETARA.",
    };
  }
  if (license.status === "suspended") {
    return {
      ...base,
      state: "suspended",
      canWrite: false,
      canOrder: false,
      message: "Lisensi sedang ditangguhkan.",
    };
  }
  if (!license.expires_at) {
    return {
      ...base,
      state: "read_only",
      canWrite: false,
      canOrder: false,
      message: "Lisensi tidak memiliki tanggal berlaku. Hubungi dukungan OMZETARA.",
    };
  }

  const expiresAt = new Date(license.expires_at);
  const diff = expiresAt.getTime() - now.getTime();
  const daysLeft = Math.max(0, Math.ceil(diff / DAY_MS));

  if (diff > 0) {
    if (input.tenantStatus === "grace_period" || input.tenantStatus === "past_due") {
      return {
        ...base,
        state: "grace",
        canWrite: true,
        canOrder: false,
        daysLeft,
        message: `Lisensi perlu diperbarui. Masa tenggang aktif; berlaku sampai ${expiresAt.toISOString()}.`,
      };
    }
    return {
      ...base,
      state: "active",
      canWrite: true,
      canOrder: true,
      daysLeft,
      message:
        daysLeft <= 7
          ? `Lisensi aktif dan berakhir dalam ${daysLeft} hari.`
          : "Lisensi aktif.",
    };
  }

  const graceEnd = addDays(expiresAt, Math.max(0, input.graceDays));
  if (now.getTime() <= graceEnd.getTime()) {
    return {
      ...base,
      state: "grace",
      canWrite: true,
      canOrder: false,
      daysLeft: 0,
      message: `Lisensi telah berakhir. Masa tenggang berakhir dalam ${Math.max(
        0,
        Math.ceil((graceEnd.getTime() - now.getTime()) / DAY_MS),
      )} hari.`,
    };
  }

  return {
    ...base,
    state: "read_only",
    canWrite: false,
    canOrder: false,
    daysLeft: 0,
    message: "Masa lisensi dan tenggang telah berakhir. Data tersedia hanya-baca.",
  };
}

export interface PaidPeriodInput {
  start: Date;
  months: number;
  bonusDays: number;
}

export interface PaidPeriodResult {
  paidPeriodStart: Date;
  paidPeriodEnd: Date;
  bonusDays: number;
  expiresAt: Date;
}

export function calculatePaidPeriod(input: PaidPeriodInput): PaidPeriodResult {
  const months = Math.max(1, Math.floor(input.months));
  const bonusDays = Math.max(0, Math.floor(input.bonusDays));
  const paidPeriodEnd = addMonths(input.start, months);
  const expiresAt = addDays(paidPeriodEnd, bonusDays);
  return {
    paidPeriodStart: input.start,
    paidPeriodEnd,
    bonusDays,
    expiresAt,
  };
}

export function isPromotionActive(
  promotion: { is_active: boolean; starts_at: string; ends_at: string | null },
  now = new Date(),
): boolean {
  if (!promotion.is_active) return false;
  const start = new Date(promotion.starts_at);
  if (Number.isNaN(start.getTime()) || start.getTime() > now.getTime()) return false;
  if (promotion.ends_at) {
    const end = new Date(promotion.ends_at);
    if (!Number.isNaN(end.getTime()) && end.getTime() < now.getTime()) return false;
  }
  return true;
}

export function licenseStatusLabel(status: LicenseStatus | null): string {
  const labels: Record<LicenseStatus, string> = {
    trial: "Uji coba",
    active: "Aktif",
    expired: "Kedaluwarsa",
    suspended: "Ditangguhkan",
    revoked: "Dicabut",
  };
  return status ? labels[status] : "Belum ada";
}
