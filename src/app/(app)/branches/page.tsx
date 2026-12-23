import type { Metadata } from "next";
import { Building2, Pencil, Plus } from "lucide-react";
import { Badge, Alert } from "@/components/ui/feedback";
import { ButtonLink } from "@/components/ui/button";
import { SubmitButton } from "@/components/ui/submit-button";
import { Card, CardHeader, EmptyState, Field, PageHeader } from "@/components/ui/layout";
import { createServerSupabase } from "@/lib/supabase/server";
import { requireTenantContext } from "@/lib/tenant";
import { deleteBranchAction, saveBranchAction } from "@/app/(app)/catalog-actions";
import type { Branch } from "@/lib/types";

export const metadata: Metadata = { title: "Cabang" };

export default async function BranchesPage({
  searchParams,
}: {
  searchParams: Promise<{ edit?: string }>;
}) {
  const context = await requireTenantContext();
  if (!context.isAdmin) return <p className="text-sm text-muted">Halaman ini hanya untuk admin toko.</p>;

  const params = await searchParams;
  const supabase = await createServerSupabase();
  const { data } = await supabase
    .from("branches")
    .select("*")
    .eq("tenant_id", context.tenant.id)
    .order("created_at");
  const branches = (data ?? []) as Branch[];
  const editing = params.edit ? branches.find((branch) => branch.id === params.edit) ?? null : null;
  const branchLimit = context.plan?.max_branches;

  return (
    <>
      <PageHeader
        title="Cabang"
        actions={<ButtonLink href="/applications#qris" variant="secondary">QRIS aplikasi</ButtonLink>}
        description="Cabang membantu memisahkan operasional kasir dan perangkat. Minimal satu cabang aktif diperlukan."
      />

      {branchLimit !== null && branchLimit !== undefined ? (
        <Alert tone="neutral" className="mb-4">
          Paket {context.plan?.name} mendukung hingga {branchLimit} cabang. Terpakai: {branches.filter((branch) => branch.is_active).length}.
        </Alert>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[360px_1fr]">
        <Card className="h-fit">
          <CardHeader
            title={editing ? "Ubah cabang" : "Cabang baru"}
            action={editing ? <ButtonLink href="/branches" variant="ghost" size="sm">Batal</ButtonLink> : undefined}
          />
          <form action={saveBranchAction} className="space-y-4 p-4">
            {editing ? <input type="hidden" name="id" value={editing.id} /> : null}
            <Field label="Nama cabang" htmlFor="name">
              <input id="name" name="name" required maxLength={80} className="input-base" defaultValue={editing?.name ?? ""} placeholder="Contoh: Cabang Kemang" />
            </Field>
            <Field label="Kode" htmlFor="code" help="Opsional, maksimal 20 karakter.">
              <input id="code" name="code" maxLength={20} className="input-base" defaultValue={editing?.code ?? ""} placeholder="KMG" />
            </Field>
            <Field label="Alamat" htmlFor="address">
              <textarea id="address" name="address" rows={2} className="input-base resize-y" defaultValue={editing?.address ?? ""} />
            </Field>
            <Field label="Telepon" htmlFor="phone">
              <input id="phone" name="phone" maxLength={30} className="input-base" defaultValue={editing?.phone ?? ""} placeholder="08xx" />
            </Field>
            <label className="flex items-center gap-2 text-sm text-ink">
              <input
                type="checkbox"
                name="isActive"
                defaultChecked={editing ? editing.is_active : true}
                className="h-4 w-4 rounded border-line text-accent focus:ring-accent"
              />
              Cabang aktif
            </label>
            <SubmitButton className="w-full" pendingLabel="Menyimpan…">
              <Plus className="h-4 w-4" /> {editing ? "Simpan perubahan" : "Tambah cabang"}
            </SubmitButton>
          </form>
        </Card>

        <Card>
          <CardHeader title={`${branches.length} cabang`} />
          {branches.length === 0 ? (
            <EmptyState icon={<Building2 className="h-5 w-5" />} title="Belum ada cabang" description="Buat cabang pertama untuk operasional kasir." />
          ) : (
            <div className="divide-y divide-line">
              {branches.map((branch) => (
                <div key={branch.id} className="flex flex-wrap items-start justify-between gap-3 px-4 py-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-medium text-ink">{branch.name}</p>
                      {branch.code ? <Badge>{branch.code}</Badge> : null}
                      <Badge tone={branch.is_active ? "positive" : "neutral"}>{branch.is_active ? "Aktif" : "Nonaktif"}</Badge>
                    </div>
                    <p className="mt-1 text-xs leading-5 text-muted">{branch.address || "Alamat belum diisi"}</p>
                    {branch.phone ? <p className="text-xs text-muted">{branch.phone}</p> : null}
                  </div>
                  <div className="flex gap-1">
                    <ButtonLink href={`/branches?edit=${branch.id}`} variant="ghost" size="sm">
                      <Pencil className="h-3.5 w-3.5" /> Ubah
                    </ButtonLink>
                    {branch.is_active ? (
                      <form action={deleteBranchAction}>
                        <input type="hidden" name="id" value={branch.id} />
                        <SubmitButton
                          variant="ghost"
                          size="sm"
                          className="text-danger hover:bg-dangerSoft"
                          confirmMessage={`Nonaktifkan cabang "${branch.name}"?`}
                          pendingLabel="Memproses…"
                        >
                          Nonaktifkan
                        </SubmitButton>
                      </form>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>
      </div>
    </>
  );
}
