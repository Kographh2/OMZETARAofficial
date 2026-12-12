import Link from "next/link";
import { redirect } from "next/navigation";
import { MonitorSmartphone } from "lucide-react";
import { BrandWordmark } from "@/components/brand";
import { createAdminClient } from "@/lib/supabase/server";
import { getScannerSession } from "@/lib/scanner";
import { DisplayClient } from "./display-client";
import { disconnectDisplayAction } from "./actions";

export const dynamic = "force-dynamic";

export default async function DisplayPage() {
  const session = await getScannerSession();
  if (!session) {
    return (
      <main className="flex min-h-dvh items-center justify-center px-4">
        <div className="w-full max-w-sm rounded border border-line bg-white p-6 text-center">
          <MonitorSmartphone className="mx-auto h-6 w-6 text-muted" />
          <h1 className="mt-3 text-base font-semibold text-ink">Layar belum terhubung</h1>
          <p className="mt-2 text-sm leading-6 text-muted">
            Minta admin toko membuat tautan pairing perangkat dengan jenis Layar pelanggan.
          </p>
          <Link href="/" className="mt-4 inline-block text-xs font-medium text-accent hover:underline">
            Kembali ke OMZETARA
          </Link>
        </div>
      </main>
    );
  }
  if (session.deviceType !== "customer_display") {
    redirect("/scanner");
  }

  const admin = createAdminClient();
  const [{ data: device }, { data: settings }] = await Promise.all([
    admin
      .from("scanner_devices")
      .select("display_channel_key, device_name")
      .eq("id", session.deviceId)
      .eq("tenant_id", session.tenantId)
      .maybeSingle(),
    admin
      .from("tenant_settings")
      .select("customer_display_enabled")
      .eq("tenant_id", session.tenantId)
      .maybeSingle(),
  ]);

  if (!device || !settings?.customer_display_enabled) {
    return (
      <main className="flex min-h-dvh items-center justify-center px-4">
        <div className="w-full max-w-sm rounded border border-line bg-white p-6 text-center">
          <MonitorSmartphone className="mx-auto h-6 w-6 text-muted" />
          <h1 className="mt-3 text-base font-semibold text-ink">Layar pelanggan dinonaktifkan</h1>
          <p className="mt-2 text-sm leading-6 text-muted">
            Admin toko dapat mengaktifkan layar pelanggan dari Pengaturan → Pembayaran & layar.
          </p>
          <form action={disconnectDisplayAction} className="mt-4">
            <button type="submit" className="text-xs font-medium text-accent hover:underline">
              Putuskan perangkat ini
            </button>
          </form>
        </div>
      </main>
    );
  }

  return (
    <DisplayClient
      channelKey={device.display_channel_key}
      tenantName={session.tenantName}
      deviceName={device.device_name}
      branchName={session.branchName}
    />
  );
}
