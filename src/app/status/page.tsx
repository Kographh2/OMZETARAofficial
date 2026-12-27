import Link from "next/link";
import { MotionLogo } from "@/components/brand-opening";
import { createAdminClient, createServerSupabase } from "@/lib/supabase/server";
import { readMaintenance, stages, statusTime } from "@/lib/maintenance";
import { Refresh } from "./refresh";

export const dynamic = "force-dynamic";
export const metadata = { title: "Status layanan dan berita OMZETARA" };
async function updates() {
  try {
    const { data, error } = await createAdminClient()
      .from("status_updates")
      .select("created_at,kind,title,body,id")
      .order("created_at", { ascending: false })
      .limit(40)
      .abortSignal(AbortSignal.timeout(5000));
    return error ? null : data;
  } catch {
    return null;
  }
}
export default async function Status() {
  const [state, items] = await Promise.all([
    createServerSupabase()
      .then(readMaintenance)
      .catch(() => null),
    updates(),
  ]);
  const active = state?.web || state?.app;
  return (
    <main className="min-h-dvh bg-paper px-5 py-10 text-ink">
      <div className="mx-auto max-w-2xl">
        <header className="flex items-center justify-between">
          <Link prefetch={false} href="/" aria-label="Beranda OMZETARA">
            <MotionLogo className="w-36" />
          </Link>
          <Refresh />
        </header>
        <h1 className="mt-12 text-3xl font-semibold tracking-tight">
          Status layanan
        </h1>
        <p className="mt-2 text-sm text-muted">
          Status pemeliharaan diperiksa setiap 30 detik.
        </p>
        <section
          className="my-6 divide-y divide-line rounded-xl border border-line bg-white px-5"
          aria-live="polite"
        >
          {(["web", "app"] as const).map((key) => (
            <div
              key={key}
              className="flex flex-wrap justify-between gap-2 py-4 text-sm"
            >
              <strong>
                {key === "web" ? "Web OMZETARA" : "Aplikasi kasir"}
              </strong>
              <span
                className={
                  state?.[key] ? "font-medium text-accent" : "text-muted"
                }
              >
                {!state
                  ? "Belum tersedia"
                  : state[key]
                    ? stages[state.status]
                    : "Tidak ada pemeliharaan"}
              </span>
            </div>
          ))}
          {active && (
            <div className="py-4 text-sm">
              <p className="whitespace-pre-wrap break-words leading-6">
                {state?.message}
              </p>
              <a
                href="/maintenance"
                className="mt-2 inline-block text-accent underline"
              >
                Lihat tahapan pekerjaan
              </a>
            </div>
          )}
        </section>
        <h2 className="mt-10 text-xl font-semibold">
          Berita & riwayat layanan
        </h2>
        <div className="mt-4 divide-y divide-line border-t border-line">
          {!items ? (
            <p role="alert" className="py-5">
              Berita belum dapat dimuat. Coba periksa lagi.
            </p>
          ) : !items.length ? (
            <p className="py-5 text-muted">Belum ada pembaruan.</p>
          ) : (
            items.map((item) => (
              <article key={item.id} className="py-5">
                <time dateTime={item.created_at} className="text-xs text-muted">
                  {statusTime(item.created_at)}
                </time>
                <h3 className="mt-1 break-words font-semibold">
                  {item.kind === "news"
                    ? ""
                    : (item.kind === "resolved"
                        ? "Pemeliharaan selesai"
                        : stages[item.kind as keyof typeof stages]) + " · "}
                  {item.title}
                </h3>
                <p className="mt-2 whitespace-pre-wrap break-words text-sm leading-6">
                  {item.body}
                </p>
              </article>
            ))
          )}
        </div>
      </div>
    </main>
  );
}
