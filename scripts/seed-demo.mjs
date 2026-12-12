import { loadEnv, adminClient, findOrCreateUser, requireEnv } from "./_env.mjs";

loadEnv();

const email = requireEnv("DEMO_USER_EMAIL").trim().toLowerCase();
const password = requireEnv("DEMO_USER_PASSWORD");
if (password.length < 10) {
  console.error("DEMO_USER_PASSWORD minimal 10 karakter.");
  process.exit(1);
}
const slug = (process.env.DEMO_TENANT_SLUG || "demo-kopi-senja").trim().toLowerCase();
const tenantName = "Kopi Senja Demo";

const admin = adminClient();

async function one(query, label) {
  const { data, error } = await query;
  if (error) throw new Error(`${label}: ${error.message}`);
  return data;
}

try {
  const { user, created } = await findOrCreateUser(admin, {
    email,
    password,
    displayName: "Admin Kopi Senja",
  });

  await one(
    admin.from("profiles").upsert(
      { id: user.id, email, display_name: "Admin Kopi Senja" },
      { onConflict: "id" },
    ),
    "profil demo",
  );

  let tenant = await one(
    admin.from("tenants").select("id, owner_user_id, slug").eq("slug", slug).maybeSingle(),
    "tenant demo",
  );
  if (tenant && tenant.owner_user_id !== user.id) {
    throw new Error(`Slug ${slug} sudah dipakai akun lain. Set DEMO_TENANT_SLUG berbeda.`);
  }
  if (!tenant) {
    tenant = await one(
      admin
        .from("tenants")
        .insert({
          owner_user_id: user.id,
          name: tenantName,
          slug,
          description: "Kedai kopi contoh untuk pengembangan lokal.",
          status: "active",
          ordering_enabled: true,
        })
        .select("id, owner_user_id, slug")
        .single(),
      "membuat tenant demo",
    );
  }

  await one(
    admin
      .from("tenant_memberships")
      .upsert(
        { tenant_id: tenant.id, user_id: user.id, role: "tenant_admin", is_active: true },
        { onConflict: "tenant_id,user_id" },
      ),
    "membership demo",
  );

  await one(
    admin.from("tenant_settings").upsert(
      {
        tenant_id: tenant.id,
        receipt_footer: "Terima kasih. Sampai jumpa lagi.",
        tax_percent: 0,
        service_charge_percent: 0,
        accept_orders: true,
        customer_name_required: false,
      },
      { onConflict: "tenant_id" },
    ),
    "pengaturan demo",
  );

  await one(
    admin.from("store_customizations").upsert(
      {
        tenant_id: tenant.id,
        primary_color: "#14243A",
        accent_color: "#C9551D",
        font_mode: "default",
      },
      { onConflict: "tenant_id" },
    ),
    "kustomisasi demo",
  );

  let branch = await one(
    admin.from("branches").select("id").eq("tenant_id", tenant.id).limit(1).maybeSingle(),
    "cabang demo",
  );
  if (!branch) {
    branch = await one(
      admin
        .from("branches")
        .insert({
          tenant_id: tenant.id,
          name: "Outlet Utama",
          code: "PUSAT",
          address: "Jl. Contoh No. 1, Jakarta",
          is_active: true,
        })
        .select("id")
        .single(),
      "membuat cabang demo",
    );
  }

  const { count: productCount, error: countError } = await admin
    .from("products")
    .select("id", { count: "exact", head: true })
    .eq("tenant_id", tenant.id);
  if (countError) throw new Error(`menghitung produk: ${countError.message}`);

  if ((productCount ?? 0) === 0) {
    const categoryRows = await one(
      admin
        .from("categories")
        .upsert(
          [
            { tenant_id: tenant.id, name: "Kopi", sort_order: 1, is_active: true },
            { tenant_id: tenant.id, name: "Makanan", sort_order: 2, is_active: true },
          ],
          { onConflict: "tenant_id,name" },
        )
        .select("id, name"),
      "kategori demo",
    );
    const kopi = categoryRows.find((row) => row.name === "Kopi")?.id ?? null;
    const makanan = categoryRows.find((row) => row.name === "Makanan")?.id ?? null;

    await one(
      admin.from("products").insert([
        {
          tenant_id: tenant.id,
          category_id: kopi,
          name: "Kopi Susu Senja",
          sku: "KOPI-SUSU",
          description: "Espresso, susu segar, gula aren.",
          price_idr: 22000,
          cost_idr: 9000,
          is_available: true,
          is_featured: true,
          sort_order: 1,
        },
        {
          tenant_id: tenant.id,
          category_id: kopi,
          name: "Americano",
          sku: "AMERICANO",
          description: "Espresso dan air.",
          price_idr: 18000,
          cost_idr: 5000,
          is_available: true,
          is_featured: false,
          sort_order: 2,
        },
        {
          tenant_id: tenant.id,
          category_id: makanan,
          name: "Roti Bakar",
          sku: "ROTI-BAKAR",
          description: "Roti bakar cokelat keju.",
          price_idr: 20000,
          cost_idr: 7000,
          is_available: true,
          is_featured: false,
          sort_order: 3,
        },
      ]),
      "produk demo",
    );
  }

  const existingLicense = await one(
    admin.from("licenses").select("id").eq("tenant_id", tenant.id).limit(1).maybeSingle(),
    "lisensi demo",
  );
  if (!existingLicense) {
    const plan = await one(
      admin
        .from("plans")
        .select("id")
        .eq("code", "growth")
        .maybeSingle(),
      "paket growth",
    );
    const fallback = plan ?? (await one(admin.from("plans").select("id").eq("is_active", true).limit(1).maybeSingle(), "paket aktif"));
    if (!fallback) throw new Error("Tidak ada paket aktif. Jalankan supabase/seed.sql terlebih dahulu.");
    const expires = new Date(Date.now() + 90 * 86_400_000).toISOString();
    await one(
      admin.from("licenses").insert({
        tenant_id: tenant.id,
        plan_id: fallback.id,
        status: "trial",
        source: "trial",
        trial_started_at: new Date().toISOString(),
        expires_at: expires,
        bonus_days: 0,
      }),
      "membuat lisensi demo",
    );
  }

  const appUrl = (process.env.NEXT_PUBLIC_APP_URL || "http://localhost:3000").replace(/\/$/, "");
  console.log(`Demo siap: ${tenantName}`);
  console.log(`Login: ${email}${created ? " (akun baru)" : " (akun sudah ada, kata sandi tidak diubah)"}`);
  console.log(`Toko: ${appUrl}/order/${slug}`);
  console.log(`Kasir: ${appUrl}/pos`);
} catch (error) {
  console.error(error instanceof Error ? error.message : "Seed demo gagal.");
  process.exit(1);
}
