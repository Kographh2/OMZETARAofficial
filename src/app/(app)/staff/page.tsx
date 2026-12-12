import type { Metadata } from "next";
import { RefreshCw, UserPlus, Users } from "lucide-react";
import { Alert, Badge } from "@/components/ui/feedback";
import { SubmitButton } from "@/components/ui/submit-button";
import { Card, CardHeader, Field, PageHeader } from "@/components/ui/layout";
import { EmptyState } from "@/components/ui/layout";
import { requireTenantAdmin } from "@/lib/tenant";
import { createServerSupabase } from "@/lib/supabase/server";
import { formatDate } from "@/lib/utils";
import { DAY_LABELS } from "@/lib/tenant-defaults";
import {
  inviteStaffAction,
  recoverStaffInviteAction,
  syncStaffProfileAction,
  updateStaffAction,
} from "@/app/(app)/staff-actions";

export const metadata: Metadata = { title: "Staf" };

interface MembershipRow {
  id: string;
  user_id: string;
  role: "tenant_admin" | "cashier";
  is_active: boolean;
  created_at: string;
}
interface StaffProfileRow {
  user_id: string;
  display_name: string | null;
  branch_id: string | null;
  is_active: boolean;
}
interface BranchRow {
  id: string;
  name: string;
  is_active: boolean;
}

export default async function StaffPage({
  searchParams,
}: {
  searchParams: Promise<{ notif?: string; kind?: string }>;
}) {
  const context = await requireTenantAdmin();
  const params = await searchParams;
  if (!context.isAdmin) return null;
  const supabase = await createServerSupabase();

  const { data: membershipData } = await supabase
    .from("tenant_memberships")
    .select("id, user_id, role, is_active, created_at")
    .eq("tenant_id", context.tenant.id)
    .order("created_at", { ascending: true });
  const memberships = (membershipData ?? []) as MembershipRow[];
  const userIds = memberships.map((row) => row.user_id);

  const [{ data: profileData }, { data: staffData }, { data: branchData }] = await Promise.all([
    supabase.from("profiles").select("id, display_name, email").in("id", userIds),
    supabase
      .from("staff_profiles")
      .select("user_id, display_name, branch_id, is_active")
      .eq("tenant_id", context.tenant.id),
    supabase
      .from("branches")
      .select("id, name, is_active")
      .eq("tenant_id", context.tenant.id)
      .order("name"),
  ]);

  const profiles = new Map(
    ((profileData ?? []) as { id: string; display_name: string | null; email: string | null }[]).map((profile) => [
      profile.id,
      profile,
    ]),
  );
  const staffProfiles = new Map(
    ((staffData ?? []) as StaffProfileRow[]).map((profile) => [profile.user_id, profile]),
  );
  const branches = (branchData ?? []) as BranchRow[];
  const branchNames = new Map(branches.map((branch) => [branch.id, branch.name]));
  const activeAdmins = memberships.filter((row) => row.role === "tenant_admin" && row.is_active).length;
  const activeCashiers = memberships.filter((row) => row.role === "cashier" && row.is_active).length;
  const cashierLimit = context.plan?.max_cashiers ?? null;
  const cashierFull = cashierLimit !== null && activeCashiers >= cashierLimit;
  const openDays = context.settings?.open_days ?? [];

  return (
    <>
      <PageHeader
        title="Staf & akses"
        description="Undang kasir atau admin toko. Setiap staf hanya dapat mengakses tenant ini."
      />
      {params.notif ? (
        <Alert
          tone={params.kind === "success" ? "success" : params.kind === "warning" ? "warning" : "danger"}
          className="mb-4"
        >
          {params.notif}
        </Alert>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[1fr_340px]">
        <Card>
          <CardHeader
            title="Anggota toko"
            description={`${activeAdmins} admin aktif · ${activeCashiers}${cashierLimit !== null ? ` / ${cashierLimit}` : ""} kasir aktif`}
            action={<Badge tone="neutral">Tenant ini</Badge>}
          />
          {memberships.length === 0 ? (
            <EmptyState icon={<Users className="h-6 w-6" />} title="Belum ada staf" description="Undang anggota pertama untuk membantu operasional toko." />
          ) : (
            <div className="divide-y divide-line">
              {memberships.map((membership) => {
                const profile = profiles.get(membership.user_id);
                const detail = staffProfiles.get(membership.user_id);
                const isSelf = membership.user_id === context.user.id;
                const isLastAdmin =
                  membership.role === "tenant_admin" && membership.is_active && activeAdmins <= 1;
                return (
                  <div key={membership.id} className="p-4">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-ink">
                          {detail?.display_name || profile?.display_name || "Tanpa nama"}
                          {isSelf ? <span className="ml-2 text-2xs font-normal text-muted">Anda</span> : null}
                        </p>
                        <p className="truncate text-xs text-muted">{profile?.email ?? "Email belum tersedia"}</p>
                        <p className="mt-1 text-2xs text-muted">
                          Bergabung {formatDate(membership.created_at)}
                          {detail?.branch_id ? ` · ${branchNames.get(detail.branch_id) ?? "Cabang"}` : " · Semua cabang"}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <Badge tone={membership.role === "tenant_admin" ? "info" : "neutral"}>
                          {membership.role === "tenant_admin" ? "Admin" : "Kasir"}
                        </Badge>
                        <Badge tone={membership.is_active ? "positive" : "neutral"}>
                          {membership.is_active ? "Aktif" : "Nonaktif"}
                        </Badge>
                      </div>
                    </div>
                    <form action={updateStaffAction} className="mt-3 grid items-end gap-2 rounded border border-line bg-paper p-3 sm:grid-cols-[1fr_1fr_auto_auto]">
                      <input type="hidden" name="membershipId" value={membership.id} />
                      <Field label="Peran" htmlFor={`role-${membership.id}`}>
                        <select id={`role-${membership.id}`} name="role" defaultValue={membership.role} disabled={!context.access.canWrite} className="input-base">
                          <option value="cashier">Kasir</option>
                          <option value="tenant_admin">Admin toko</option>
                        </select>
                      </Field>
                      <Field label="Cabang" htmlFor={`branch-${membership.id}`}>
                        <select id={`branch-${membership.id}`} name="branchId" defaultValue={detail?.branch_id ?? ""} disabled={!context.access.canWrite} className="input-base">
                          <option value="">Semua cabang</option>
                          {branches.map((branch) => (
                            <option key={branch.id} value={branch.id}>{branch.name}{branch.is_active ? "" : " (nonaktif)"}</option>
                          ))}
                        </select>
                      </Field>
                      <label className="flex h-9 items-center gap-1.5 text-xs text-ink">
                        <input type="checkbox" name="isActive" defaultChecked={membership.is_active} disabled={isSelf || isLastAdmin || !context.access.canWrite} className="h-3.5 w-3.5" />
                        Aktif
                      </label>
                      <SubmitButton size="sm" variant="secondary" disabled={!context.access.canWrite} pendingLabel="…">Simpan</SubmitButton>
                    </form>
                    {isSelf ? <p className="mt-1.5 text-2xs text-muted">Akun sendiri tidak dapat dinonaktifkan atau diturunkan perannya.</p> : null}
                    {isLastAdmin && !isSelf ? <p className="mt-1.5 text-2xs text-muted">Admin aktif terakhir harus tetap ada.</p> : null}
                    {!detail ? (
                      <form action={syncStaffProfileAction} className="mt-2 flex flex-wrap items-center gap-2">
                        <input type="hidden" name="membershipId" value={membership.id} />
                        <SubmitButton size="sm" variant="secondary" disabled={!context.access.canWrite} pendingLabel="Menyinkronkan…">
                          <RefreshCw className="h-3.5 w-3.5" /> Sinkronkan profil
                        </SubmitButton>
                        <span className="text-2xs text-muted">
                          Profil staf belum tersimpan. Sinkronkan tanpa mengirim undangan ulang.
                        </span>
                      </form>
                    ) : null}
                  </div>
                );
              })}
            </div>
          )}
        </Card>

        <aside className="space-y-4">
          <Card>
            <CardHeader title="Undang staf" description="Undangan dikirim melalui email Supabase." />
            <form action={inviteStaffAction} className="space-y-3 p-4">
              <Field label="Nama" htmlFor="displayName">
                <input id="displayName" name="displayName" required maxLength={80} className="input-base" placeholder="Nama staf" />
              </Field>
              <Field label="Email" htmlFor="email">
                <input id="email" name="email" type="email" required autoComplete="off" className="input-base" placeholder="nama@toko.id" />
              </Field>
              <Field label="Peran" htmlFor="role">
                <select id="role" name="role" defaultValue="cashier" className="input-base">
                  <option value="cashier">Kasir</option>
                  <option value="tenant_admin">Admin toko</option>
                </select>
              </Field>
              <Field label="Cabang" htmlFor="branchId" help="Opsional. Kasir tetap tunduk pada akses cabang saat login.">
                <select id="branchId" name="branchId" className="input-base">
                  <option value="">Semua cabang</option>
                  {branches.filter((branch) => branch.is_active).map((branch) => (
                    <option key={branch.id} value={branch.id}>{branch.name}</option>
                  ))}
                </select>
              </Field>
              <SubmitButton className="w-full" disabled={!context.access.canWrite || cashierFull} pendingLabel="Mengundang…">
                <UserPlus className="h-4 w-4" /> Kirim undangan
              </SubmitButton>
              {cashierFull ? <p className="text-2xs leading-5 text-danger">Kuota kasir paket {context.plan?.name} penuh. Nonaktifkan kasir lain atau tingkatkan paket.</p> : null}
              <p className="text-2xs leading-5 text-muted">
                Jika SMTP Supabase belum dikonfigurasi, undangan tidak akan terkirim dan sistem menampilkan pesan gagal. Tidak ada kredensial yang dikirim melalui WhatsApp.
              </p>
            </form>
          </Card>

          <Card>
            <CardHeader
              title="Pulihkan undangan"
              description="Untuk undangan yang emailnya sudah terkirim tetapi profil belum tersimpan."
            />
            <form action={recoverStaffInviteAction} className="space-y-3 p-4">
              <Field label="Email staf" htmlFor="recoverEmail">
                <input id="recoverEmail" name="email" type="email" required autoComplete="off" className="input-base" placeholder="nama@toko.id" />
              </Field>
              <Field label="Peran" htmlFor="recoverRole">
                <select id="recoverRole" name="role" defaultValue="cashier" className="input-base">
                  <option value="cashier">Kasir</option>
                  <option value="tenant_admin">Admin toko</option>
                </select>
              </Field>
              <SubmitButton className="w-full" variant="secondary" disabled={!context.access.canWrite} pendingLabel="Mensinkronkan…">
                <RefreshCw className="h-4 w-4" /> Sinkronkan, tanpa email ulang
              </SubmitButton>
              <p className="text-2xs leading-5 text-muted">
                Tombol ini hanya menyiapkan keanggotaan dan profil untuk akun yang sudah ada. Tidak akan mengirim undangan atau kata sandi baru.
              </p>
            </form>
          </Card>

          <Card>
            <CardHeader title="Jam operasional" />
            <div className="p-4 text-xs leading-5 text-muted">
              <p className="font-medium text-ink">{context.settings?.open_time.slice(0, 5)}–{context.settings?.close_time.slice(0, 5)}</p>
              <p>{openDays.map((day) => DAY_LABELS[day]).filter(Boolean).join(", ") || "Belum diatur"}</p>
              <p className="mt-2">Staf tidak dibatasi jam login, tetapi pemesanan publik mengikuti pengaturan toko.</p>
            </div>
          </Card>

          <div className="rounded border border-line bg-white p-4 text-2xs leading-5 text-muted">
            <p className="text-xs font-medium text-ink">Keamanan akses</p>
            <p className="mt-1">Perubahan peran dan status staf dicatat pada audit log. Gunakan akun pribadi per staf, jangan berbagi kata sandi.</p>
          </div>
        </aside>
      </div>
    </>
  );
}
