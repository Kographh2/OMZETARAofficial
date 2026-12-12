import type { Metadata } from "next";
import Link from "next/link";
import { Pencil, Plus } from "lucide-react";
import { Alert, Badge } from "@/components/ui/feedback";
import { Card, CardHeader, Field, PageHeader } from "@/components/ui/layout";
import { SubmitButton } from "@/components/ui/submit-button";
import { requireSuperAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { formatIDR } from "@/lib/utils";
import { savePlanAction } from "@/app/super-admin/admin-actions";

export const metadata: Metadata = { title: "Paket" };

interface PlanRow {
  id: string;
  code: string;
  name: string;
  description: string | null;
  price_idr: number;
  duration_days: number;
  trial_days: number;
  max_branches: number | null;
  max_cashiers: number | null;
  max_products: number | null;
  is_active: boolean;
  is_public: boolean;
  sort_order: number;
}

export default async function PlansPage({
  searchParams,
}: {
  searchParams: Promise<{ edit?: string; notif?: string; kind?: string }>;
}) {
  await requireSuperAdmin();
  const params = await searchParams;
  const admin = createAdminClient();
  const { data } = await admin
    .from("plans")
    .select("*")
    .order("sort_order", { ascending: true })
    .order("created_at", { ascending: true });
  const plans = (data ?? []) as PlanRow[];
  const editing = params.edit ? plans.find((plan) => plan.id === params.edit) ?? null : null;

  return (
    <>
      <PageHeader
        title="Paket & harga"
        description="Semua harga dan batas paket dapat diubah. Jangan mengandalkan nilai seed untuk produksi."
        actions={<Link href="/super-admin/plans" className="inline-flex items-center gap-1 rounded border border-line bg-white px-3 py-2 text-xs font-medium text-ink hover:bg-paper"><Plus className="h-3.5 w-3.5" /> Paket baru</Link>}
      />
      {params.notif ? (
        <Alert tone={params.kind === "success" ? "success" : "danger"} className="mb-4">{params.notif}</Alert>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
        <Card>
          <CardHeader title="Daftar paket" description={`${plans.length} paket`} />
          <div className="divide-y divide-line">
            {plans.map((plan) => (
              <div key={plan.id} className="flex flex-wrap items-start justify-between gap-3 p-4">
                <div className="min-w-0">
                  <p className="flex items-center gap-2 text-sm font-semibold text-ink">
                    {plan.name}
                    {!plan.is_active ? <Badge tone="neutral">Nonaktif</Badge> : plan.is_public ? <Badge tone="positive">Publik</Badge> : <Badge tone="info">Internal</Badge>}
                  </p>
                  <p className="text-xs text-muted">{plan.code} · {plan.duration_days} hari · uji coba {plan.trial_days} hari</p>
                  <p className="mt-1 text-xs text-ink">{formatIDR(plan.price_idr)}</p>
                  <p className="mt-1 text-2xs text-muted">
                    Cabang {plan.max_branches ?? "∞"} · Kasir {plan.max_cashiers ?? "∞"} · Produk {plan.max_products ?? "∞"}
                  </p>
                </div>
                <Link href={`/super-admin/plans?edit=${plan.id}`} className="inline-flex items-center gap-1 rounded border border-line px-2 py-1 text-2xs font-medium text-ink hover:bg-paper">
                  <Pencil className="h-3 w-3" /> Edit
                </Link>
              </div>
            ))}
            {plans.length === 0 ? <p className="px-4 py-6 text-xs text-muted">Belum ada paket. Buat paket pertama.</p> : null}
          </div>
        </Card>

        <aside>
          <Card>
            <CardHeader title={editing ? `Edit ${editing.name}` : "Paket baru"} description="Kosongkan batas untuk tak terbatas." />
            <form action={savePlanAction} className="space-y-3 p-4">
              {editing ? <input type="hidden" name="id" value={editing.id} /> : null}
              <div className="grid grid-cols-2 gap-3">
                <Field label="Kode" htmlFor="code">
                  <input id="code" name="code" required maxLength={30} defaultValue={editing?.code ?? ""} className="input-base" placeholder="pro" />
                </Field>
                <Field label="Urutan" htmlFor="sortOrder">
                  <input id="sortOrder" name="sortOrder" type="number" min={0} defaultValue={editing?.sort_order ?? 0} className="input-base" />
                </Field>
              </div>
              <Field label="Nama" htmlFor="name">
                <input id="name" name="name" required maxLength={60} defaultValue={editing?.name ?? ""} className="input-base" placeholder="Pro" />
              </Field>
              <Field label="Deskripsi" htmlFor="description">
                <input id="description" name="description" maxLength={200} defaultValue={editing?.description ?? ""} className="input-base" />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Harga (Rp)" htmlFor="priceIdr">
                  <input id="priceIdr" name="priceIdr" type="number" min={0} required defaultValue={editing?.price_idr ?? 0} className="input-base" />
                </Field>
                <Field label="Durasi (hari)" htmlFor="durationDays">
                  <input id="durationDays" name="durationDays" type="number" min={1} required defaultValue={editing?.duration_days ?? 30} className="input-base" />
                </Field>
              </div>
              <Field label="Uji coba (hari)" htmlFor="trialDays">
                <input id="trialDays" name="trialDays" type="number" min={0} required defaultValue={editing?.trial_days ?? 90} className="input-base" />
              </Field>
              <div className="grid grid-cols-3 gap-2">
                <Field label="Cabang" htmlFor="maxBranches">
                  <input id="maxBranches" name="maxBranches" type="number" min={0} defaultValue={editing?.max_branches ?? ""} placeholder="∞" className="input-base" />
                </Field>
                <Field label="Kasir" htmlFor="maxCashiers">
                  <input id="maxCashiers" name="maxCashiers" type="number" min={0} defaultValue={editing?.max_cashiers ?? ""} placeholder="∞" className="input-base" />
                </Field>
                <Field label="Produk" htmlFor="maxProducts">
                  <input id="maxProducts" name="maxProducts" type="number" min={0} defaultValue={editing?.max_products ?? ""} placeholder="∞" className="input-base" />
                </Field>
              </div>
              <div className="flex gap-4 text-xs text-ink">
                <label className="flex items-center gap-1.5"><input type="checkbox" name="isActive" defaultChecked={editing?.is_active ?? true} className="h-3.5 w-3.5" /> Aktif</label>
                <label className="flex items-center gap-1.5"><input type="checkbox" name="isPublic" defaultChecked={editing?.is_public ?? true} className="h-3.5 w-3.5" /> Tampil di harga</label>
              </div>
              <SubmitButton className="w-full" pendingLabel="Menyimpan…">Simpan paket</SubmitButton>
              <p className="text-2xs leading-5 text-muted">Paket nonaktif tidak dapat dipilih untuk aktivasi baru. Lisensi lama tetap berlaku.</p>
            </form>
          </Card>
        </aside>
      </div>
    </>
  );
}
