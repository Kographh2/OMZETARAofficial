"use server";

import { redirect } from "next/navigation";
import QRCode from "qrcode";
import { requireSuperAdmin } from "@/lib/auth";
import { createServerSupabase } from "@/lib/supabase/server";
import type { MfaEnrollState, MfaVerifyState } from "@/lib/mfa-shared";

function codeFromForm(formData: FormData): string {
  return String(formData.get("code") ?? "").replace(/\s/g, "");
}

export async function startTotpEnrollmentAction(
  _previous: MfaEnrollState,
  _formData: FormData,
): Promise<MfaEnrollState> {
  await requireSuperAdmin({ requireMfa: false });
  const supabase = await createServerSupabase();
  const { data: factorData } = await supabase.auth.mfa.listFactors();
  const verified = factorData?.all?.filter(
    (factor) => factor.factor_type === "totp" && factor.status === "verified",
  );
  if (verified && verified.length > 0) {
    return { status: "error", message: "Autentikator sudah aktif. Muat ulang halaman." };
  }

  for (const factor of factorData?.all ?? []) {
    if (factor.factor_type === "totp" && factor.status === "unverified") {
      await supabase.auth.mfa.unenroll({ factorId: factor.id });
    }
  }

  const { data, error } = await supabase.auth.mfa.enroll({
    factorType: "totp",
    friendlyName: "OMZETARA Super Admin",
  });
  if (error || !data) {
    console.error("[mfa] enroll gagal:", error?.message ?? "unknown");
    return { status: "error", message: "Autentikator gagal dibuat. Coba lagi." };
  }
  try {
    const qrDataUrl = await QRCode.toDataURL(data.totp.uri, {
      width: 260,
      margin: 1,
      color: { dark: "#0B1F44", light: "#FFFFFF" },
    });
    return {
      status: "ready",
      factorId: data.id,
      secret: data.totp.secret,
      qrDataUrl,
    };
  } catch {
    return {
      status: "ready",
      factorId: data.id,
      secret: data.totp.secret,
    };
  }
}

export async function confirmTotpSetupAction(
  _previous: MfaVerifyState,
  formData: FormData,
): Promise<MfaVerifyState> {
  await requireSuperAdmin({ requireMfa: false });
  const factorId = String(formData.get("factorId") ?? "");
  const code = codeFromForm(formData);
  if (!factorId || !/^\d{6}$/.test(code)) {
    return { status: "error", message: "Masukkan kode 6 digit dari aplikasi autentikator." };
  }
  const supabase = await createServerSupabase();
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
  if (error) {
    return { status: "error", message: "Kode tidak valid atau kedaluwarsa. Coba kode terbaru." };
  }
  redirect("/super-admin");
}

export async function verifySuperAdminMfaAction(
  _previous: MfaVerifyState,
  formData: FormData,
): Promise<MfaVerifyState> {
  await requireSuperAdmin({ requireMfa: false });
  const factorId = String(formData.get("factorId") ?? "");
  const code = codeFromForm(formData);
  if (!factorId || !/^\d{6}$/.test(code)) {
    return { status: "error", message: "Masukkan kode 6 digit." };
  }
  const supabase = await createServerSupabase();
  const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId, code });
  if (error) {
    return { status: "error", message: "Kode tidak valid. Periksa waktu perangkat dan coba lagi." };
  }
  redirect("/super-admin");
}
