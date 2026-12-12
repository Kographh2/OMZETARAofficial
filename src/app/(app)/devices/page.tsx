import type { Metadata } from "next";
import { Camera, MonitorSmartphone, Radio, ShieldCheck, Usb } from "lucide-react";
import { Alert, Badge } from "@/components/ui/feedback";
import { Card, CardHeader, PageHeader } from "@/components/ui/layout";
import { EmptyState } from "@/components/ui/layout";
import { ConfirmSubmit } from "@/components/confirm-submit";
import { requireTenantAdmin } from "@/lib/tenant";
import { createServerSupabase } from "@/lib/supabase/server";
import { getScannerUrl } from "@/lib/config";
import { formatDateTime } from "@/lib/utils";
import { DevicePairingForm } from "@/app/(app)/devices/device-pairing-form";
import { revokeDeviceAction } from "@/app/(app)/devices/actions";

export const metadata: Metadata = { title: "Perangkat" };

interface DeviceRow {
  id: string;
  device_name: string;
  device_type: "phone_camera" | "hid_scanner" | "customer_display";
  status: string;
  paired_at: string | null;
  last_seen_at: string | null;
  revoked_at: string | null;
  branch_id: string | null;
  created_at: string;
  branches: { name: string } | { name: string }[] | null;
}

function deviceTypeLabel(type: DeviceRow["device_type"]): string {
  if (type === "phone_camera") return "Kamera ponsel";
  if (type === "customer_display") return "Layar pelanggan";
  return "HID keyboard wedge";
}

function branchName(value: DeviceRow["branches"]): string {
  if (!value) return "Semua cabang";
  return Array.isArray(value) ? value[0]?.name ?? "Semua cabang" : value.name;
}

function statusTone(status: string): "positive" | "warning" | "neutral" | "danger" {
  if (status === "paired") return "positive";
  if (status === "unpaired") return "warning";
  if (status === "revoked") return "danger";
  return "neutral";
}

function relativeSeen(value: string | null): string {
  if (!value) return "Belum pernah terhubung";
  const diff = Date.now() - new Date(value).getTime();
  if (diff < 60_000) return "Baru saja aktif";
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)} menit lalu`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)} jam lalu`;
  return formatDateTime(value);
}

export default async function DevicesPage({
  searchParams,
}: {
  searchParams: Promise<{ notif?: string; kind?: string }>;
}) {
  const context = await requireTenantAdmin();
  const params = await searchParams;
  if (!context.isAdmin) return null;
  const supabase = await createServerSupabase();
  const [{ data: deviceData }, { data: branchData }] = await Promise.all([
    supabase
      .from("scanner_devices")
      .select("id, device_name, device_type, status, paired_at, last_seen_at, revoked_at, branch_id, created_at, branches(name)")
      .eq("tenant_id", context.tenant.id)
      .order("created_at", { ascending: false }),
    supabase
      .from("branches")
      .select("id, name, is_active")
      .eq("tenant_id", context.tenant.id)
      .eq("is_active", true)
      .order("name"),
  ]);
  const devices = (deviceData ?? []) as unknown as DeviceRow[];
  const branches = (branchData ?? []) as { id: string; name: string; is_active: boolean }[];
  const activeDevices = devices.filter((device) => !device.revoked_at);
  const onlineDevices = activeDevices.filter(
    (device) => device.last_seen_at && Date.now() - new Date(device.last_seen_at).getTime() < 300_000,
  );
  const scannerUrl = getScannerUrl();
  const httpsReady = scannerUrl.startsWith("https://") || scannerUrl.startsWith("http://localhost");

  return (
    <>
      <PageHeader
        title="Perangkat & layar"
        description="Hubungkan kamera ponsel, scanner HID, atau layar pelanggan ke toko. Setiap perangkat punya sesi sendiri dan dapat dicabut."
        actions={<Badge tone={onlineDevices.length ? "positive" : "neutral"}>{onlineDevices.length} aktif sekarang</Badge>}
      />
      {params.notif ? (
        <Alert tone={params.kind === "success" ? "success" : "danger"} className="mb-4">{params.notif}</Alert>
      ) : null}
      {!httpsReady ? (
        <Alert tone="warning" className="mb-4">
          Host scanner <span className="font-medium">{scannerUrl}</span> bukan HTTPS. Kamera browser memerlukan HTTPS
          (localhost diperbolehkan untuk pengembangan). Scanner HID tetap dapat dipakai.
        </Alert>
      ) : null}

      <div className="grid gap-4 lg:grid-cols-[1fr_360px]">
        <Card>
          <CardHeader
            title="Daftar perangkat"
            description={`${activeDevices.length} perangkat terdaftar · ${context.plan?.name ?? "Tanpa paket"}`}
          />
          {devices.length === 0 ? (
            <EmptyState
              icon={<MonitorSmartphone className="h-6 w-6" />}
              title="Belum ada perangkat"
              description="Buat tautan pairing untuk menghubungkan ponsel atau scanner HID."
            />
          ) : (
            <div className="divide-y divide-line">
              {devices.map((device) => (
                <div key={device.id} className="flex flex-wrap items-start justify-between gap-3 p-4">
                  <div className="min-w-0">
                    <p className="flex items-center gap-1.5 text-sm font-semibold text-ink">
                      {device.device_type === "phone_camera" ? <Camera className="h-4 w-4 text-muted" /> : device.device_type === "customer_display" ? <MonitorSmartphone className="h-4 w-4 text-muted" /> : <Usb className="h-4 w-4 text-muted" />}
                      {device.device_name}
                    </p>
                    <p className="mt-0.5 text-xs text-muted">
                      {branchName(device.branches)} · {deviceTypeLabel(device.device_type)}
                    </p>
                    <p className="mt-1 text-2xs text-muted">
                      {device.revoked_at ? `Dicabut ${formatDateTime(device.revoked_at)}` : relativeSeen(device.last_seen_at)}
                      {device.paired_at ? ` · Dipasangkan ${formatDateTime(device.paired_at)}` : ""}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge tone={statusTone(device.status)}>
                      {device.status === "paired" ? "Terhubung" : device.status === "unpaired" ? "Menunggu pairing" : "Dicabut"}
                    </Badge>
                    {!device.revoked_at ? (
                      <form action={revokeDeviceAction}>
                        <input type="hidden" name="deviceId" value={device.id} />
                        <ConfirmSubmit
                          message={`Cabut ${device.device_name}? Sesi perangkat aktif akan langsung berhenti.`}
                          variant="ghost"
                          disabled={!context.access.canWrite}
                        >
                          Cabut
                        </ConfirmSubmit>
                      </form>
                    ) : null}
                  </div>
                </div>
              ))}
            </div>
          )}
        </Card>

        <aside className="space-y-4">
          <Card>
            <CardHeader title="Pairing perangkat baru" description="Tautan satu kali, berlaku 10 menit." />
            <div className="p-4">
              <DevicePairingForm branches={branches} />
            </div>
          </Card>

          <Card>
            <CardHeader title="Cara menghubungkan" />
            <ol className="space-y-3 p-4 text-xs leading-5 text-muted">
              <li className="flex gap-2"><span className="font-semibold text-ink">1.</span> Buat tautan pairing dan pilih cabang.</li>
              <li className="flex gap-2"><span className="font-semibold text-ink">2.</span> Pindai QR dengan ponsel kasir, buka tautan, lalu konfirmasi.</li>
              <li className="flex gap-2"><span className="font-semibold text-ink">3.</span> Izinkan kamera atau buka layar pelanggan pada perangkat yang dipasangkan. Gunakan HTTPS; kamera tidak tersedia di HTTP biasa.</li>
              <li className="flex gap-2"><span className="font-semibold text-ink">4.</span> Scanner HID dapat mengetik kode lalu Enter tanpa pairing kamera. Layar pelanggan menyimpan sesi lebih lama untuk perangkat tetap.</li>
            </ol>
          </Card>

          <div className="rounded border border-line bg-white p-4 text-2xs leading-5 text-muted">
            <p className="flex items-center gap-1.5 text-xs font-medium text-ink"><ShieldCheck className="h-4 w-4" /> Batas keamanan</p>
            <p className="mt-1">QR hanya berisi token pairing sementara, bukan kredensial permanen. Sesi scanner disimpan sebagai cookie httpOnly dan hash token di server.</p>
            <p className="mt-2 flex items-center gap-1.5"><Radio className="h-3 w-3" /> Kode yang dipindai masuk ke antrean scan tenant; tidak otomatis menandai pesanan lunas.</p>
          </div>
        </aside>
      </div>
    </>
  );
}
