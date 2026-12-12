import Link from "next/link";
import { CalendarClock } from "lucide-react";
import { Alert } from "@/components/ui/feedback";
import type { License, TenantAccess } from "@/lib/types";
import { formatDate } from "@/lib/utils";
import { licenseStatusLabel } from "@/lib/licensing";

export function LicenseNotice({
  access,
  license,
  planName,
}: {
  access: TenantAccess;
  license: License | null;
  planName: string | null;
}) {
  if (access.state === "active" && (access.daysLeft ?? 999) > 7) return null;

  const tone =
    access.state === "active"
      ? "info"
      : access.state === "grace" || access.state === "read_only"
        ? "warning"
        : "danger";

  return (
    <Alert
      tone={tone}
      title={`Lisensi ${planName ?? "toko"} · ${licenseStatusLabel(access.licenseStatus)}`}
      className="mb-4"
      action={
        <Link href="/contact" className="whitespace-nowrap text-xs font-semibold underline underline-offset-2">
          Hubungi kami
        </Link>
      }
    >
      <span>{access.message}</span>
      {access.expiresAt ? (
        <span className="ml-1 inline-flex items-center gap-1">
          <CalendarClock className="inline h-3.5 w-3.5" />
          Berlaku sampai {formatDate(access.expiresAt)}.
        </span>
      ) : null}
      {license?.status === "trial" ? " Aktivasi lisensi dilakukan manual melalui WhatsApp setelah verifikasi." : null}
    </Alert>
  );
}
