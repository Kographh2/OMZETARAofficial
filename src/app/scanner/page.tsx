import { HolidayNotice } from "@/components/holiday-notice";
import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft, LogOut, ShieldCheck, Smartphone } from "lucide-react";
import { getScannerSession } from "@/lib/scanner";
import { getAppUrl } from "@/lib/config";
import { ScannerClient } from "@/app/scanner/scanner-client";
import { disconnectScannerAction } from "@/app/scanner/actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Scanner" };

export default async function ScannerPage({
  searchParams,
}: {
  searchParams: Promise<{ paired?: string; mode?: string }>;
}) {
  const params = await searchParams;
  const cashMode = params.mode === "cash";
  const session = await getScannerSession();

  if (!session) {
    return (
      <div className="mt-3 space-y-4">
        <div className="rounded-xl border border-white/15 bg-white/5 p-5">
          <div className="flex h-12 w-12 items-center justify-center rounded-full border border-white/15 bg-white/5">
            <Smartphone className="h-5 w-5" />
          </div>
          <h1 className="mt-4 text-xl font-semibold">Perangkat belum terhubung</h1>
          <p className="mt-2 text-sm leading-6 text-white/60">
            Buka tautan pairing dari admin toko, lalu konfirmasi perangkat ini. Tautan hanya berlaku 10 menit dan sekali pakai.
          </p>
          <a
            href={`${getAppUrl()}/devices`}
            className="mt-5 inline-flex items-center gap-2 rounded-md bg-white px-4 py-2 text-sm font-semibold text-ink hover:bg-white/90"
          >
            <ArrowLeft className="h-4 w-4" /> Buka pengaturan perangkat
          </a>
        </div>
        <div className="rounded-xl border border-white/10 bg-white/[0.03] p-4 text-2xs leading-5 text-white/50">
          <p className="flex items-center gap-1.5 text-xs font-medium text-white/75"><ShieldCheck className="h-4 w-4" /> Tidak ada kredensial permanen di tautan</p>
          <p className="mt-1">Pairing menggunakan token acak sementara. Sesi perangkat dapat dicabut oleh admin kapan saja.</p>
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-3">
      {params.paired === "1" ? (
        <div className="rounded-lg border border-emerald-300/30 bg-emerald-400/10 px-3 py-2 text-sm text-emerald-100">
          Perangkat berhasil terhubung.
        </div>
      ) : null}

      <div className="flex items-center justify-between gap-2">
        <Link href={cashMode ? `${getAppUrl()}/scanner` : `${getAppUrl()}/dashboard`} className="inline-flex items-center gap-1 text-2xs text-white/55 hover:text-white">
          <ArrowLeft className="h-3 w-3" /> {cashMode ? "Scanner order" : "Dashboard"}
        </Link>
        <form action={disconnectScannerAction}>
          <button type="submit" className="inline-flex items-center gap-1 rounded border border-white/15 px-2 py-1 text-2xs text-white/60 hover:bg-white/10 hover:text-white">
            <LogOut className="h-3 w-3" /> Putuskan perangkat
          </button>
        </form>
      </div>
      <div className="flex flex-wrap gap-2">
        <Link
          href={`${getAppUrl()}/scanner`}
          className="inline-flex items-center gap-1 rounded-md border border-white/15 px-3 py-1.5 text-xs text-white/70 hover:bg-white/10 hover:text-white"
        >
          Scanner order
        </Link>
        <Link
          href={`${getAppUrl()}/scanner?mode=cash`}
          className="inline-flex items-center gap-1 rounded-md bg-emerald-400/15 px-3 py-1.5 text-xs font-semibold text-emerald-100 border border-emerald-300/25 hover:bg-emerald-400/20"
        >
          Scanner Konfirmasi Tunai
        </Link>
      </div>

      <HolidayNotice staff initial={Date.now()} />
      <ScannerClient
        deviceName={session.deviceName}
        branchName={session.branchName}
        deviceType={session.deviceType}
        mode={cashMode ? "cash" : "order"}
      />
    </div>
  );
}
