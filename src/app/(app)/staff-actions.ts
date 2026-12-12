"use server";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { createAdminClient } from "@/lib/supabase/server";
import { assertQuota, requireWritableTenantAdmin } from "@/lib/tenant";
import { writeAuditLog } from "@/lib/audit";
import { firstIssue, staffInviteSchema, staffUpdateSchema } from "@/lib/validation";
import { getAppUrl } from "@/lib/config";
import type { TenantContext, TenantRole } from "@/lib/types";

type SyncResult =
  | { ok: true; profile: unknown }
  | { ok: false; code?: string; message: string };

function fail(message: string): never {
  redirect(`/staff?notif=${encodeURIComponent(message)}&kind=error`);
}

function success(message: string): never {
  redirect(`/staff?notif=${encodeURIComponent(message)}&kind=success`);
}

function warning(message: string): never {
  redirect(`/staff?notif=${encodeURIComponent(message)}&kind=warning`);
}

/**
 * Short, human-readable summary of a failed profile write. The raw Supabase/Postgres
 * message is logged server-side; here we keep it concise and safe to show so the
 * admin can tell a schema problem from a quota problem.
 */
function describeSyncError(error: SyncResult): string {
  if (!error.ok) {
    switch (error.code) {
      case "42P10":
        return "konflik skema profil staf";
      case "23503":
        return "relasi tenant/anggota tidak valid";
      case "23505":
        return "anggota sudah ada";
      case "42501":
        return "izin akses ditolak";
      default:
        return error.message.slice(0, 160);
    }
  }
  return "unknown";
}

async function syncStaffMember(
  admin: ReturnType<typeof createAdminClient>,
  input: {
    tenantId: string;
    userId: string;
    displayName: string;
    role: TenantRole;
    branchId: string | null;
    isActive: boolean;
  },
): Promise<SyncResult> {
  const { data, error } = await admin.rpc("sync_staff_member", {
    p_tenant_id: input.tenantId,
    p_user_id: input.userId,
    p_display_name: input.displayName,
    p_role: input.role,
    p_branch_id: input.branchId,
    p_is_active: input.isActive,
  });

  if (error) {
    return { ok: false, code: error.code, message: error.message };
  }
  return { ok: true, profile: data };
}

/**
 * Case-insensitive profile lookup. A missing profile is not an error: inviting
 * creates the auth user and the profiles row through the auth trigger. Errors
 * are surfaced instead of silently falling through to a second invite.
 */
async function findProfileByEmail(
  admin: ReturnType<typeof createAdminClient>,
  email: string,
): Promise<{ data: { id: string; email: string | null; display_name: string | null } | null; error?: string }> {
  const { data, error } = await admin
    .from("profiles")
    .select("id, email, display_name")
    .eq("email", email)
    .maybeSingle();

  if (error) return { data: null, error: error.message };
  if (data) return { data };

  const normalized = email.toLowerCase();
  if (normalized === email) return { data: null };

  const fallback = await admin
    .from("profiles")
    .select("id, email, display_name")
    .eq("email", normalized)
    .maybeSingle();

  if (fallback.error) return { data: null, error: fallback.error.message };
  return { data: fallback.data };
}

function displayNameFor(
  profile: { display_name: string | null; email: string | null },
  fallback: string,
): string {
  const fromProfile = profile.display_name?.trim();
  if (fromProfile) return fromProfile;
  const localPart = profile.email?.split("@")[0]?.trim();
  return localPart && localPart.length >= 2 ? localPart : fallback;
}

export async function inviteStaffAction(formData: FormData): Promise<void> {
  let context: TenantContext;
  try {
    context = await requireWritableTenantAdmin();
  } catch (error) {
    redirect(`/staff?notif=${encodeURIComponent(error instanceof Error ? error.message : "Akses ditolak.")}&kind=error`);
  }

  const parsed = staffInviteSchema.safeParse({
    email: formData.get("email"),
    displayName: formData.get("displayName"),
    role: formData.get("role"),
    branchId: formData.get("branchId"),
  });
  if (!parsed.success) fail(firstIssue(parsed.error));
  if (parsed.data.role === "cashier") {
    try {
      await assertQuota(context, "cashier");
    } catch (error) {
      fail(error instanceof Error ? error.message : "Kuota kasir tidak tersedia.");
    }
  }

  const admin = createAdminClient();
  const email = parsed.data.email;
  const displayName = parsed.data.displayName.trim();

  const found = await findProfileByEmail(admin, email);
  if (found.error) {
    console.error("[staff] gagal membaca profil berdasarkan email:", found.error);
    fail("Data profil tidak dapat dibaca saat memeriksa email. Coba lagi beberapa detik sekarang; undangan tidak dikirim ulang.");
  }

  const existingProfile = found.data;
  let userId: string;
  let invited = false;
  let reactivating = false;

  if (existingProfile) {
    const { data: otherMembership, error: otherError } = await admin
      .from("tenant_memberships")
      .select("id")
      .eq("user_id", existingProfile.id)
      .eq("is_active", true)
      .neq("tenant_id", context.tenant.id)
      .limit(1)
      .maybeSingle();

    if (otherError) {
      console.error("[staff] gagal memeriksa keanggotaan lain:", otherError.message);
      fail("Data keanggotaan tidak dapat diperiksa. Coba lagi beberapa detik sekarang; undangan tidak dikirim ulang.");
    }
    if (otherMembership) {
      fail("Email ini sudah terhubung ke toko lain. Satu akun hanya dapat mengakses satu toko.");
    }

    const { data: existingMembership, error: membershipError } = await admin
      .from("tenant_memberships")
      .select("id, is_active")
      .eq("tenant_id", context.tenant.id)
      .eq("user_id", existingProfile.id)
      .maybeSingle();

    if (membershipError) {
      console.error("[staff] gagal memeriksa keanggotaan toko:", membershipError.message);
      fail("Data keanggotaan tidak dapat diperiksa. Coba lagi beberapa detik sekarang; undangan tidak dikirim ulang.");
    }

    if (existingMembership?.is_active) {
      fail("Email ini sudah menjadi anggota toko.");
    }
    reactivating = Boolean(existingMembership);
    userId = existingProfile.id;
  } else {
    const appUrl = getAppUrl();
    const { data: invitedUser, error: inviteError } = await admin.auth.admin.inviteUserByEmail(email, {
      redirectTo: `${appUrl}/auth/callback?next=/auth/set-password`,
      data: { display_name: displayName },
    });

    if (inviteError || !invitedUser?.user) {
      console.error("[staff] invite gagal:", inviteError?.message ?? "no user");
      fail(
        "Undangan gagal dikirim. Pastikan email belum terdaftar dan konfigurasi email Supabase aktif. Tidak ada akun staf yang dibuat.",
      );
    }

    userId = invitedUser.user.id;
    invited = true;
  }

  // Membership and profile are written atomically. If this fails we deliberately
  // do NOT delete the auth user: the invitation email is already in the
  // recipient's inbox, and deleting it would orphan a delivered invite. The
  // admin can retry with "Pulihkan undangan" using the same email, which sends
  // no second invitation.
  const synced = await syncStaffMember(admin, {
    tenantId: context.tenant.id,
    userId,
    displayName,
    role: parsed.data.role,
    branchId: parsed.data.branchId ?? null,
    isActive: true,
  });

  if (!synced.ok) {
    console.error("[staff] sinkronisasi profil gagal:", synced.code, synced.message);
    warning(
      `Undangan terkirim ke ${email}, tetapi profil staf belum disimpan (${describeSyncError(synced)}). ` +
        "Email tidak akan dikirim ulang. Gunakan \"Pulihkan undangan\" di halaman ini dengan email yang sama untuk mencoba lagi.",
    );
  }

  await writeAuditLog({
    actorUserId: context.user.id,
    tenantId: context.tenant.id,
    action: invited ? "staff.invited" : reactivating ? "staff.reactivated" : "staff.added",
    targetType: "membership",
    targetId: userId,
    metadata: { role: parsed.data.role, invited, reactivating },
  });
  revalidatePath("/staff");

  if (invited) {
    success(`Undangan terkirim ke ${email}. Staf perlu membuka tautan email dan membuat kata sandi.`);
  }
  if (reactivating) {
    success(`${email} diaktifkan kembali sebagai staf.`);
  }
  success(`${email} ditambahkan ke toko. Mereka dapat masuk menggunakan kata sandi akun yang sudah ada.`);
}

export async function updateStaffAction(formData: FormData): Promise<void> {
  const context = await requireWritableTenantAdmin();
  const parsed = staffUpdateSchema.safeParse({
    membershipId: formData.get("membershipId"),
    role: formData.get("role"),
    branchId: formData.get("branchId"),
    isActive: formData.get("isActive"),
  });
  if (!parsed.success) fail(firstIssue(parsed.error));

  const admin = createAdminClient();
  const { data: membership } = await admin
    .from("tenant_memberships")
    .select("id, user_id, role, is_active")
    .eq("id", parsed.data.membershipId)
    .eq("tenant_id", context.tenant.id)
    .maybeSingle();
  if (!membership) fail("Anggota staf tidak ditemukan.");

  if (membership.user_id === context.user.id) {
    if (!parsed.data.isActive) fail("Anda tidak dapat menonaktifkan akun sendiri.");
    if (parsed.data.role !== "tenant_admin") fail("Anda tidak dapat menurunkan peran akun sendiri.");
  }

  if (!parsed.data.isActive || parsed.data.role !== "tenant_admin") {
    const { count } = await admin
      .from("tenant_memberships")
      .select("id", { count: "exact", head: true })
      .eq("tenant_id", context.tenant.id)
      .eq("role", "tenant_admin")
      .eq("is_active", true);
    const targetWasActiveAdmin = membership.role === "tenant_admin" && membership.is_active;
    if (targetWasActiveAdmin && (count ?? 0) <= 1) {
      fail("Minimal satu admin aktif harus tersedia.");
    }
  }

  if (parsed.data.role === "cashier" && membership.role !== "cashier") {
    try {
      await assertQuota(context, "cashier");
    } catch (error) {
      fail(error instanceof Error ? error.message : "Kuota kasir tidak tersedia.");
    }
  }

  const { data: profile } = await admin
    .from("profiles")
    .select("display_name, email")
    .eq("id", membership.user_id)
    .maybeSingle();
  const { data: currentStaffProfile } = await admin
    .from("staff_profiles")
    .select("branch_id")
    .eq("tenant_id", context.tenant.id)
    .eq("user_id", membership.user_id)
    .maybeSingle();

  // Keep the existing branch when the form does not change it; the previous
  // implementation wrote null and silently cleared the assignment.
  const branchId = parsed.data.branchId ?? currentStaffProfile?.branch_id ?? null;
  const displayName = displayNameFor(profile ?? { display_name: null, email: null }, "Staf");

  const synced = await syncStaffMember(admin, {
    tenantId: context.tenant.id,
    userId: membership.user_id,
    displayName,
    role: parsed.data.role,
    branchId,
    isActive: parsed.data.isActive,
  });

  if (!synced.ok) {
    console.error("[staff] sinkronisasi profil gagal:", synced.code, synced.message);
    fail(`Perubahan staf gagal disimpan (${describeSyncError(synced)}). Coba lagi; email tidak akan dikirim ulang.`);
  }

  await writeAuditLog({
    actorUserId: context.user.id,
    tenantId: context.tenant.id,
    action: "staff.updated",
    targetType: "membership",
    targetId: membership.id,
    metadata: { role: parsed.data.role, is_active: parsed.data.isActive },
  });
  revalidatePath("/staff");
  success("Data staf diperbarui.");
}

/**
 * Retry for a member whose membership exists but whose staff profile is missing
 * (for example after a previous failed sync). Never sends an invitation email.
 */
export async function syncStaffProfileAction(formData: FormData): Promise<void> {
  const context = await requireWritableTenantAdmin();
  const membershipId = String(formData.get("membershipId") ?? "");
  if (!membershipId) fail("Data staf tidak valid.");

  const admin = createAdminClient();
  const { data: membership, error: membershipError } = await admin
    .from("tenant_memberships")
    .select("id, user_id, role, is_active")
    .eq("id", membershipId)
    .eq("tenant_id", context.tenant.id)
    .maybeSingle();

  if (membershipError) {
    console.error("[staff] gagal membaca keanggotaan untuk sinkronisasi:", membershipError.message);
    fail("Data keanggotaan staf tidak dapat dibaca. Coba lagi.");
  }
  if (!membership) fail("Anggota staf tidak ditemukan.");

  const { data: profile, error: profileError } = await admin
    .from("profiles")
    .select("id, display_name, email")
    .eq("id", membership.user_id)
    .maybeSingle();

  if (profileError) {
    console.error("[staff] gagal membaca profil auth:", profileError.message);
    fail("Profil pengguna auth tidak dapat dibaca. Hubungi dukungan platform.");
  }
  if (!profile) {
    console.error("[staff] profil auth tidak ditemukan:", membership.user_id);
    fail("Profil pengguna auth tidak ditemukan. Hubungi dukungan platform; undangan tidak dikirim ulang.");
  }

  const { data: existing } = await admin
    .from("staff_profiles")
    .select("branch_id")
    .eq("tenant_id", context.tenant.id)
    .eq("user_id", membership.user_id)
    .maybeSingle();

  const synced = await syncStaffMember(admin, {
    tenantId: context.tenant.id,
    userId: membership.user_id,
    displayName: displayNameFor(profile, "Staf"),
    role: membership.role,
    branchId: existing?.branch_id ?? null,
    isActive: membership.is_active,
  });

  if (!synced.ok) {
    console.error("[staff] sinkronisasi profil gagal:", synced.code, synced.message);
    fail(`Sinkronisasi profil gagal (${describeSyncError(synced)}). Email tidak akan dikirim ulang. Coba lagi.`);
  }

  await writeAuditLog({
    actorUserId: context.user.id,
    tenantId: context.tenant.id,
    action: "staff.profile.synced",
    targetType: "membership",
    targetId: membership.id,
    metadata: { role: membership.role },
  });
  revalidatePath("/staff");
  success(`Profil ${profile.email ?? "staf"} disinkronkan. Undangan tidak dikirim ulang.`);
}

/**
 * Recovery for an invitation whose auth user exists but whose membership/profile
 * write failed (and therefore produced no membership row). Looks the user up by
 * email and syncs locally; it never calls inviteUserByEmail, so no duplicate
 * invitation can be sent.
 */
export async function recoverStaffInviteAction(formData: FormData): Promise<void> {
  const context = await requireWritableTenantAdmin();
  const parsed = staffInviteSchema
    .pick({ email: true, role: true })
    .safeParse({ email: formData.get("email"), role: formData.get("role") });
  if (!parsed.success) fail(firstIssue(parsed.error));

  const admin = createAdminClient();
  const email = parsed.data.email;

  const found = await findProfileByEmail(admin, email);
  if (found.error) {
    console.error("[staff] gagal membaca profil untuk recovery:", found.error);
    fail("Data profil tidak dapat dibaca. Coba lagi.");
  }
  if (!found.data) {
    fail(`Belum ada akun untuk ${email}. Undangan tidak dikirim ulang; periksa kembali emailnya.`);
  }

  const { data: otherMembership, error: otherError } = await admin
    .from("tenant_memberships")
    .select("id")
    .eq("user_id", found.data.id)
    .eq("is_active", true)
    .neq("tenant_id", context.tenant.id)
    .limit(1)
    .maybeSingle();

  if (otherError) {
    console.error("[staff] gagal memeriksa keanggotaan lain saat recovery:", otherError.message);
    fail("Data keanggotaan tidak dapat diperiksa. Coba lagi.");
  }
  if (otherMembership) {
    fail("Email ini sudah terhubung ke toko lain. Satu akun hanya dapat mengakses satu toko.");
  }

  const { data: existingMembership } = await admin
    .from("tenant_memberships")
    .select("id, is_active")
    .eq("tenant_id", context.tenant.id)
    .eq("user_id", found.data.id)
    .maybeSingle();

  if (existingMembership?.is_active) {
    fail("Email ini sudah menjadi anggota toko.");
  }

  const synced = await syncStaffMember(admin, {
    tenantId: context.tenant.id,
    userId: found.data.id,
    displayName: displayNameFor(found.data, "Staf"),
    role: parsed.data.role,
    branchId: null,
    isActive: true,
  });

  if (!synced.ok) {
    console.error("[staff] recovery sinkronisasi gagal:", synced.code, synced.message);
    fail(`Recovery gagal (${describeSyncError(synced)}). Email tidak akan dikirim ulang. Coba lagi.`);
  }

  await writeAuditLog({
    actorUserId: context.user.id,
    tenantId: context.tenant.id,
    action: "staff.invite.recovered",
    targetType: "membership",
    targetId: found.data.id,
    metadata: { previous_membership_id: existingMembership?.id ?? null },
  });
  revalidatePath("/staff");
  success(`${email} disinkronkan ke toko ini. Undangan tidak dikirim ulang.`);
}
