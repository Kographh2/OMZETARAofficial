import type { Metadata } from "next";
import { AlertTriangle, Camera, ShieldCheck } from "lucide-react";
import { loadPairingToken } from "@/lib/scanner";
import { SubmitButton } from "@/components/ui/submit-button";
import { confirmPairingAction } from "@/app/scanner/actions";

export const dynamic = "force-dynamic";
export const metadata: Metadata = { title: "Pairing perangkat" };

export default async function PairPage({
  params,
  searchParams,
}: {
  params: Promise<{ token: string }>;
  searchParams: Promise<{ error?: string }>;
}) {
  const { token } = await params;
  const { error } = await searchParams;
  const details = await loadPairingToken(token);

  if (!details) {
    return (
      <div className="mt-6 rounded-xl border border-white/15 bg-white/5 p-5">
        <p className="flex items-center gap-2 text-sm font-semibold"><AlertTriangle className="h-4 w-4 text-amber-300" /> Tautan tidak valid</p>
        <p className="mt-2 text-sm leading-6 text-white/70">
          Tautan pairing sudah dipakai, kedaluwarsa, atau perangkat telah dicabut. Minta admin toko membuat tautan baru.
        </p>
      </div>
    );
  }

  return (
    <div className="mt-2 space-y-4">
      <div className="rounded-xl border border-white/15 bg-white/5 p-5">
        <p className="text-2xs uppercase tracking-[0.16em] text-white/50">Konfirmasi perangkat</p>
        <h1 className="mt-1 text-xl font-semibold">{details.deviceName}</h1>
        <dl className="mt-4 space-y-2 text-sm">
          <div className="flex justify-between gap-4"><dt className="text-white/50">Toko</dt><dd className="text-right font-medium">{details.tenantName}</dd></div>
          <div className="flex justify-between gap-4"><dt className="text-white/50">Cabang</dt><dd className="text-right font-medium">{details.branchName ?? "Semua cabang"}</dd></div>
          <div className="flex justify-between gap-4"><dt className="text-white/50">Jenis</dt><dd className="text-right font-medium">{details.deviceType === "phone_camera" ? "Kamera ponsel" : details.deviceType === "customer_display" ? "Layar pelanggan" : "Scanner HID"}</dd></div>
          <div className="flex justify-between gap-4"><dt className="text-white/50">Berlaku sampai</dt><dd className="text-right font-medium">{new Date(details.expiresAt).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}</dd></div>
        </dl>
      </div>

      {error ? <div className="rounded-lg border border-red-300/30 bg-red-400/10 p-3 text-sm text-red-100">{error}</div> : null}

      <form action={confirmPairingAction} className="space-y-3">
        <input type="hidden" name="token" value={token} />
        <div className="rounded border border-white/15 bg-white/5 p-3 text-xs leading-5 text-white/65">
          <p className="flex items-center gap-1.5 font-medium text-white"><ShieldCheck className="h-4 w-4" /> Sebelum menghubungkan</p>
          <ul className="mt-2 list-disc space-y-1 pl-4">
            <li>Pastikan Anda berada di toko yang benar.</li>
            <li>Perangkat ini akan menerima kode scan untuk tenant tersebut.</li>
            <li>Admin dapat mencabut sesi kapan saja.</li>
          </ul>
        </div>
        <SubmitButton variant="accent" size="lg" className="w-full" pendingLabel="Menghubungkan…">
          <Camera className="h-4 w-4" /> Hubungkan perangkat ini
        </SubmitButton>
      </form>
      <p className="text-center text-2xs leading-5 text-white/40">
        Jangan bagikan tautan ini. Token hanya dapat dipakai satu kali.
      </p>
    </div>
  );
}
