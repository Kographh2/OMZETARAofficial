export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;

  const missing: string[] = [];
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL?.trim()) missing.push("NEXT_PUBLIC_SUPABASE_URL");
  if (!process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY?.trim()) missing.push("NEXT_PUBLIC_SUPABASE_ANON_KEY");
  if (!process.env.SUPABASE_SERVICE_ROLE_KEY?.trim()) missing.push("SUPABASE_SERVICE_ROLE_KEY");

  if (missing.length > 0) {
    const message = `[OMZETARA] Konfigurasi wajib belum lengkap: ${missing.join(", ")}.`;
    if (
      process.env.NODE_ENV === "production" &&
      process.env.OMZETARA_ALLOW_UNCONFIGURED !== "1"
    ) {
      throw new Error(message);
    }
    console.warn(`${message} Aplikasi berjalan dalam mode terbatas (marketing saja).`);
  }

  const binderpayKeys = [
    "BINDERPAY_PARTNER_ID",
    "BINDERPAY_PRIVATE_KEY",
    "BINDERPAY_PUBLIC_KEY",
  ];
  const binderpayPresent = binderpayKeys.filter((key) => process.env[key]?.trim());
  if (binderpayPresent.length > 0 && binderpayPresent.length < binderpayKeys.length) {
    console.warn(
      `[OMZETARA] Konfigurasi BinderPay belum lengkap: ${binderpayKeys
        .filter((key) => !binderpayPresent.includes(key))
        .join(", ")}. QRIS tetap nonaktif.`,
    );
  }
  if (
    process.env.BINDERPAY_ENV &&
    process.env.BINDERPAY_ENV !== "sandbox" &&
    process.env.BINDERPAY_ENV !== "production"
  ) {
    console.warn("[OMZETARA] BINDERPAY_ENV hanya boleh bernilai sandbox atau production.");
  }
  if (binderpayPresent.length === binderpayKeys.length) {
    const binderpayEnv =
      process.env.BINDERPAY_ENV?.trim().toLowerCase() === "production" ? "production" : "sandbox";
    console.info(`[OMZETARA] BinderPay QRIS dikonfigurasi (${binderpayEnv}).`);
  } else {
    console.warn("[OMZETARA] QRIS BinderPay belum aktif karena kredensial belum lengkap.");
  }
}
