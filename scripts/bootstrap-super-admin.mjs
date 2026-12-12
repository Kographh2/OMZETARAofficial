import { loadEnv, adminClient, findOrCreateUser, requireEnv } from "./_env.mjs";

loadEnv();

const email = requireEnv("BOOTSTRAP_SUPER_ADMIN_EMAIL").trim().toLowerCase();
const password = requireEnv("BOOTSTRAP_SUPER_ADMIN_PASSWORD");
if (password.length < 10) {
  console.error("BOOTSTRAP_SUPER_ADMIN_PASSWORD minimal 10 karakter.");
  process.exit(1);
}

const admin = adminClient();

try {
  const { user, created } = await findOrCreateUser(admin, {
    email,
    password,
    displayName: "Platform Admin",
  });

  const { error: profileError } = await admin.from("profiles").upsert(
    {
      id: user.id,
      email,
      display_name: "Platform Admin",
    },
    { onConflict: "id" },
  );
  if (profileError) throw new Error(`Profil gagal disimpan: ${profileError.message}`);

  const { error: adminError } = await admin
    .from("platform_admins")
    .upsert({ user_id: user.id, role: "platform_super_admin" }, { onConflict: "user_id" });
  if (adminError) throw new Error(`Platform admin gagal disimpan: ${adminError.message}`);

  console.log(`Super admin siap: ${email}`);
  console.log(created ? "Akun auth baru dibuat. Kata sandi sesuai environment." : "Akun auth sudah ada; kata sandi tidak diubah.");
  console.log("Login lalu selesaikan setup TOTP di /super-admin/security sebelum membuka konsol.");
} catch (error) {
  console.error(error instanceof Error ? error.message : "Bootstrap gagal.");
  process.exit(1);
}
