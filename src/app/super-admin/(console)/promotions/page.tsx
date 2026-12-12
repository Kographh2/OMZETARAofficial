import type { Metadata } from "next";
import Link from "next/link";
import { Pencil, Plus } from "lucide-react";
import { Alert, Badge } from "@/components/ui/feedback";
import { Card, CardHeader, Field, PageHeader } from "@/components/ui/layout";
import { SubmitButton } from "@/components/ui/submit-button";
import { requireSuperAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { formatDate } from "@/lib/utils";
import { savePromotionAction } from "@/app/super-admin/admin-actions";

export const metadata: Metadata = { title: "Promosi" };

interface PromotionRow {
  id: string;
  code: string;
  name: string;
  bonus_days: number;
  starts_at: string;
  ends_at: string | null;
  is_active: boolean;
  max_redemptions: number | null;
  redemption_count: number;
}

function todayJakarta(): string {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

function dateInJakarta(value: string | null | undefined): string {
  if (!value) return "";
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Asia/Jakarta",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date(value));
}

export default async function PromotionsPage({
  searchParams,
}: {
  searchParams: Promise<{ edit?: string; notif?: string; kind?: string }>;
}) {
  await requireSuperAdmin();
  const params = await searchParams;
  const admin = createAdminClient();
  const { data } = await admin
    .from("promotions")
    .select("id, code, name, bonus_days, starts_at, ends_at, is_active, max_redemptions, redemption_count")
    .order("starts_at", { ascending: false });
  const promotions = (data ?? []) as PromotionRow[];
  const editing = params.edit
    ? promotions.find((promotion) => promotion.id === params.edit) ?? null
    : null;

  return (
    <>
      <PageHeader
        title="Promosi lisensi"
        description="Atur bonus hari, masa berlaku, dan kuota promosi. Bonus tetap dibatasi satu kali per tenant."
        actions={
          <Link
            href="/super-admin/promotions"
            className="inline-flex items-center gap-1 rounded border border-line bg-white px-3 py-2 text-xs font-medium text-ink hover:bg-paper"
          >
            <Plus className="h-3.5 w-3.5" /> Promosi baru
          </Link>
        }
      />
      {params.notif ? (
        <Alert tone={params.kind === "success" ? "success" : "danger"} className="mb-4">
          {params.notif}
        </Alert>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[1fr_380px]">
        <Card>
          <CardHeader title="Daftar promosi" description={`${promotions.length} promosi`} />
          <div className="divide-y divide-line">
            {promotions.map((promotion) => (
              <div key={promotion.id} className="flex flex-wrap items-start justify-between gap-3 p-4">
                <div className="min-w-0">
                  <p className="flex flex-wrap items-center gap-2 text-sm font-semibold text-ink">
                    <span className="font-mono text-xs">{promotion.code}</span>
                    {promotion.name}
                    {!promotion.is_active ? <Badge tone="neutral">Nonaktif</Badge> : <Badge tone="positive">Aktif</Badge>}
                  </p>
                  <p className="mt-1 text-xs text-ink">+{promotion.bonus_days} hari bonus</p>
                  <p className="mt-1 text-2xs text-muted">
                    {formatDate(promotion.starts_at)} — {promotion.ends_at ? formatDate(promotion.ends_at) : "tanpa batas"}
                  </p>
                  <p className="mt-1 text-2xs text-muted">
                    Dipakai {promotion.redemption_count}
                    {promotion.max_redemptions ? ` dari ${promotion.max_redemptions}` : " kali (tanpa kuota)"}
                  </p>
                </div>
                <Link
                  href={`/super-admin/promotions?edit=${promotion.id}`}
                  className="inline-flex items-center gap-1 rounded border border-line px-2 py-1 text-2xs font-medium text-ink hover:bg-paper"
                >
                  <Pencil className="h-3 w-3" /> Edit
                </Link>
              </div>
            ))}
            {promotions.length === 0 ? (
              <p className="px-4 py-6 text-xs text-muted">Belum ada promosi. Buat promosi pertama.</p>
            ) : null}
          </div>
        </Card>

        <aside>
          <Card>
            <CardHeader
              title={editing ? `Edit ${editing.code}` : "Promosi baru"}
              description="Maksimal pembelian 0 berarti tanpa kuota."
            />
            <form action={savePromotionAction} className="space-y-3 p-4">
              {editing ? <input type="hidden" name="id" value={editing.id} /> : null}
              <div className="grid grid-cols-2 gap-3">
                <Field label="Kode" htmlFor="code">
                  <input
                    id="code"
                    name="code"
                    required
                    maxLength={30}
                    defaultValue={editing?.code ?? ""}
                    className="input-base font-mono uppercase"
                    placeholder="BONUS2"
                  />
                </Field>
                <Field label="Bonus (hari)" htmlFor="bonusDays">
                  <input
                    id="bonusDays"
                    name="bonusDays"
                    type="number"
                    min={1}
                    max={365}
                    required
                    defaultValue={editing?.bonus_days ?? 60}
                    className="input-base"
                  />
                </Field>
              </div>
              <Field label="Nama" htmlFor="name">
                <input
                  id="name"
                  name="name"
                  required
                  maxLength={80}
                  defaultValue={editing?.name ?? ""}
                  className="input-base"
                  placeholder="Bonus 2 bulan pembelian pertama"
                />
              </Field>
              <div className="grid grid-cols-2 gap-3">
                <Field label="Mulai" htmlFor="startsOn">
                  <input
                    id="startsOn"
                    name="startsOn"
                    type="date"
                    required
                    defaultValue={editing ? dateInJakarta(editing.starts_at) : todayJakarta()}
                    className="input-base"
                  />
                </Field>
                <Field label="Berakhir" htmlFor="endsOn">
                  <input
                    id="endsOn"
                    name="endsOn"
                    type="date"
                    defaultValue={editing ? dateInJakarta(editing.ends_at) : ""}
                    className="input-base"
                  />
                </Field>
              </div>
              <Field label="Kuota pemakaian" htmlFor="maxRedemptions">
                <input
                  id="maxRedemptions"
                  name="maxRedemptions"
                  type="number"
                  min={0}
                  max={1_000_000}
                  defaultValue={editing?.max_redemptions ?? 0}
                  className="input-base"
                />
              </Field>
              <label className="flex items-center gap-1.5 text-xs text-ink">
                <input
                  type="checkbox"
                  name="isActive"
                  defaultChecked={editing?.is_active ?? true}
                  className="h-3.5 w-3.5"
                />
                Promosi aktif
              </label>
              <SubmitButton className="w-full" pendingLabel="Menyimpan…">
                Simpan promosi
              </SubmitButton>
              <p className="text-2xs leading-5 text-muted">
                Promosi yang aktif dan masih berlaku muncul sebagai pilihan saat aktivasi lisensi. Kode promosi
                dicatat pada lisensi dan audit log.
              </p>
            </form>
          </Card>
        </aside>
      </div>
    </>
  );
}
