import { ExternalLink, Monitor, Save, Smartphone } from "lucide-react";
import { z } from "zod";
import { Alert } from "@/components/ui/feedback";
import { Card, CardHeader, Field, PageHeader } from "@/components/ui/layout";
import { SubmitButton } from "@/components/ui/submit-button";
import { requireSuperAdmin } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/server";
import { configureMaintenance } from "./actions";

export const metadata = { title: "Pemeliharaan platform" };

const phases = {
  scheduled: "Terjadwal",
  working: "Sedang dikerjakan",
  checking: "Dalam pemeriksaan",
};

const settings = z.object({
  maintenance_mode: z.boolean(),
  maintenance_app: z.boolean(),
  maintenance_status: z.enum(["scheduled", "working", "checking"]),
  maintenance_message: z.string().max(350),
  maintenance_revision: z.string().uuid(),
});

async function readSettings() {
  try {
    const { data, error } = await createAdminClient()
      .from("platform_settings")
      .select(
        "maintenance_mode,maintenance_app,maintenance_status,maintenance_message,maintenance_revision",
      )
      .eq("id", 1)
      .single();
    const parsed = settings.safeParse(data);
    return !error && parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

export default async function MaintenancePage({
  searchParams,
}: {
  searchParams: Promise<{ result?: string }>;
}) {
  await requireSuperAdmin();
  const [row, { result }] = await Promise.all([readSettings(), searchParams]);
  const header = (
    <PageHeader
      title="Pemeliharaan platform"
      description="Atur akses web dan pemberitahuan aplikasi untuk semua toko."
      actions={
        <a
          href="/maintenance"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-2 rounded border border-line bg-white px-3 py-2 text-sm font-medium text-ink hover:bg-paper"
        >
          Pratinjau halaman <ExternalLink className="h-4 w-4" aria-hidden />
        </a>
      }
    />
  );

  if (!row) {
    return (
      <>
        {header}
        <Alert tone="danger">
          Pengaturan belum bisa dimuat. Periksa koneksi dan pastikan migrasi
          pemeliharaan sudah diterapkan.{" "}
          <a className="underline" href="/super-admin/maintenance">
            Coba lagi
          </a>
        </Alert>
      </>
    );
  }

  const saved = result === row.maintenance_revision;
  const channels = [
    {
      name: "web",
      title: "Web",
      icon: Monitor,
      enabled: row.maintenance_mode,
      summary: row.maintenance_mode
        ? "Diblokir kecuali Admin OMZETARA"
        : "Terbuka",
      help: "Blokir akses web untuk semua pengguna kecuali Admin OMZETARA.",
    },
    {
      name: "app",
      title: "Aplikasi",
      icon: Smartphone,
      enabled: row.maintenance_app,
      summary: row.maintenance_app
        ? "Pemberitahuan aktif"
        : "Tanpa pemberitahuan",
      help: "Tampilkan pemberitahuan yang bisa ditutup. Pengguna tetap bisa memakai aplikasi.",
    },
  ];

  return (
    <>
      {header}
      {result && (
        <Alert tone={saved ? "success" : "danger"} className="mb-4">
          {saved
            ? "Pengaturan pemeliharaan tersimpan."
            : result === "invalid"
              ? "Data tidak valid. Periksa status dan batasi pesan hingga 350 karakter."
              : result === "stale" ||
                  z.string().uuid().safeParse(result).success
                ? "Pengaturan sudah berubah. Tinjau versi terbaru di bawah sebelum menyimpan lagi."
                : "Penyimpanan belum dapat dikonfirmasi. Periksa pengaturan tersimpan sebelum mencoba lagi."}
        </Alert>
      )}
      <form
        action={configureMaintenance}
        key={row.maintenance_revision}
        className="space-y-4"
      >
        <input type="hidden" name="revision" value={row.maintenance_revision} />
        <div className="grid items-start gap-4 lg:grid-cols-2">
          <Card>
            <CardHeader
              title="Kanal pemeliharaan"
              description="Web diperiksa saat dibuka dan setiap 30 detik. Aplikasi memeriksa status setiap menit."
            />
            <div className="divide-y divide-line">
              {channels.map(
                ({ name, title, icon: Icon, enabled, summary, help }) => (
                  <label
                    key={name}
                    className="flex cursor-pointer items-start gap-3 p-4 hover:bg-paper"
                  >
                    <Icon
                      className="mt-0.5 h-5 w-5 shrink-0 text-muted"
                      aria-hidden
                    />
                    <span className="flex-1">
                      <span className="block text-sm font-semibold text-ink">
                        {title}
                      </span>
                      <span
                        id={name + "-help"}
                        className="mt-1 block text-xs leading-5 text-muted"
                      >
                        {help}
                      </span>
                      <span className="mt-2 block text-xs font-medium text-ink">
                        Tersimpan · {summary}
                      </span>
                    </span>
                    <input
                      type="checkbox"
                      role="switch"
                      className="peer sr-only"
                      name={name}
                      aria-label={"Pemeliharaan " + title}
                      aria-describedby={name + "-help"}
                      defaultChecked={enabled}
                    />
                    <span
                      aria-hidden
                      className="flex h-6 w-11 shrink-0 items-center rounded-full bg-slate-400 p-1 after:h-4 after:w-4 after:rounded-full after:bg-white after:transition-transform peer-checked:bg-accent peer-checked:after:translate-x-5 peer-focus-visible:ring-2 peer-focus-visible:ring-ink peer-focus-visible:ring-offset-2"
                    />
                  </label>
                ),
              )}
            </div>
          </Card>
          <Card>
            <CardHeader
              title="Informasi untuk pengguna"
              description={
                "Status tersimpan · " + phases[row.maintenance_status]
              }
            />
            <div className="space-y-4 p-4">
              <Field
                label="Status"
                htmlFor="status"
                help="Terjadwal hanya label. Sakelar tidak berubah otomatis pada waktu tertentu."
              >
                <select
                  id="status"
                  name="status"
                  className="input-base"
                  defaultValue={row.maintenance_status}
                >
                  {Object.entries(phases).map(([value, label]) => (
                    <option key={value} value={value}>
                      {label}
                    </option>
                  ))}
                </select>
              </Field>
              <Field
                label="Pesan pemeliharaan"
                htmlFor="message"
                help="Pesan ini dapat dibaca publik. Jangan masukkan data pribadi. Maksimal 350 karakter."
              >
                <textarea
                  id="message"
                  name="message"
                  rows={4}
                  maxLength={350}
                  className="input-base min-h-28 resize-y"
                  defaultValue={row.maintenance_message}
                  placeholder="Jelaskan layanan yang terdampak dan kapan pengguna bisa mencoba lagi."
                />
              </Field>
            </div>
          </Card>
        </div>
        <div className="flex justify-end">
          <SubmitButton className="w-full sm:w-auto" pendingLabel="Menyimpan…">
            <Save className="h-4 w-4" aria-hidden /> Simpan perubahan
          </SubmitButton>
        </div>
      </form>
    </>
  );
}
