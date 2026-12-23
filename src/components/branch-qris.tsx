"use client";
import { useState } from "react";
import { Check, Loader2, QrCode } from "lucide-react";
import { setBranchQris, setPlatformBranchQris } from "@/lib/branch-qris";
import { Card, CardHeader } from "@/components/ui/layout";
import { Alert } from "@/components/ui/feedback";

type Branch = {
  id: string;
  name: string;
  tenantId: string;
  store?: string;
  enabled: boolean;
  active: boolean;
};
export function BranchQris({
  branches,
  owner,
  platform = false,
  writable = true,
}: {
  branches: Branch[] | null;
  owner: string | null;
  platform?: boolean;
  writable?: boolean;
}) {
  const [busy, setBusy] = useState("");
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  async function toggle(branch: Branch) {
    if (busy) return;
    const enabled = !branch.enabled;
    if (
      platform &&
      !owner &&
      enabled &&
      !confirm(
        "Aktifkan QRIS untuk " +
          branch.store +
          " / " +
          branch.name +
          "? Pastikan toko ini adalah pemilik rekening penerima dana platform. Aktivasi berikutnya terbatas pada cabang toko ini.",
      )
    )
      return;
    setBusy(branch.id);
    setError("");
    setSaved("");
    const change = { branchId: branch.id, enabled };
    try {
      const result = await (platform
        ? setPlatformBranchQris({ ...change, tenantId: branch.tenantId })
        : setBranchQris(change));
      if (result.error) setError(result.error);
      else
        setSaved(
          "QRIS " +
            branch.name +
            (enabled ? " diaktifkan." : " dinonaktifkan."),
        );
    } catch {
      setError("Gagal menyimpan. Periksa jaringan lalu muat ulang halaman.");
    } finally {
      setBusy("");
    }
  }
  const eligible = branches?.filter(
    (branch) => !owner || branch.tenantId === owner,
  );
  return (
    <Card id="qris" className="mt-5">
      <CardHeader
        title={
          <span className="inline-flex items-center gap-2">
            <QrCode size={17} />
            QRIS aplikasi per cabang
          </span>
        }
        description="Berlaku untuk kasir desktop dan tablet. Pembayaran web dan tagihan yang sudah diterbitkan tetap berjalan."
      />
      {!branches ? (
        <Alert tone="warning" className="m-4">
          Pengaturan QRIS belum tersedia. Hubungi Admin OMZETARA untuk memeriksa
          migrasi 0020.
        </Alert>
      ) : !branches.length ? (
        <p className="p-4 text-sm text-muted">Belum ada cabang.</p>
      ) : !eligible?.length || (!platform && !owner) ? (
        <p className="p-4 text-sm text-muted">
          Akses QRIS aplikasi belum diberikan. Hubungi Admin OMZETARA.
        </p>
      ) : (
        <>
          {platform && !owner && (
            <Alert className="m-4">
              Pilih cabang pertama dari toko penerima dana yang telah disetujui.
              Admin toko tersebut dapat mengatur cabang lainnya.
            </Alert>
          )}
          <ul className="divide-y divide-line">
            {eligible.map((branch) => {
              const on = branch.enabled && branch.active;
              return (
                <li
                  key={branch.id}
                  className="flex items-center justify-between gap-4 px-4 py-3"
                >
                  <div className="min-w-0">
                    <p className="break-words text-sm font-medium text-ink">
                      {branch.name}
                    </p>
                    <p className="mt-1 text-xs text-muted">
                      {branch.store ? branch.store + " · " : ""}
                      {!branch.active
                        ? "Cabang nonaktif"
                        : on
                          ? "QRIS aktif"
                          : "QRIS nonaktif"}
                    </p>
                  </div>
                  <button
                    type="button"
                    role="switch"
                    aria-checked={on}
                    aria-label={
                      "QRIS " + (branch.store ?? "") + " " + branch.name
                    }
                    disabled={!!busy || !branch.active || (!on && !writable)}
                    onClick={() => toggle(branch)}
                    className={
                      "flex h-7 w-12 shrink-0 items-center rounded-full p-1 transition-colors disabled:opacity-50 " +
                      (on ? "bg-positive" : "bg-slate-400")
                    }
                  >
                    <span
                      className={
                        "grid h-5 w-5 place-items-center rounded-full bg-white text-positive shadow-sm transition-transform " +
                        (on ? "translate-x-5" : "")
                      }
                    >
                      {busy === branch.id ? (
                        <Loader2 className="animate-spin" size={14} />
                      ) : on ? (
                        <Check size={14} />
                      ) : null}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </>
      )}
      {error && (
        <p role="alert" className="px-4 pb-3 text-sm text-danger">
          {error}
        </p>
      )}
      {saved && (
        <p role="status" className="px-4 pb-3 text-sm text-positive">
          {saved}
        </p>
      )}
    </Card>
  );
}
