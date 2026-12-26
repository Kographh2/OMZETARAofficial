import {QueueSettings} from "@/components/queue-settings";
import { installations } from "@/lib/installations";
import { getSalesWhatsAppNumber } from "@/lib/config";
import { PageHeader } from "@/components/ui/layout";
import { Connections } from "./connections";
import { AppQrisSettings } from "@/components/app-qris-settings";
import { WindowsDownload } from "@/components/windows-download";

export const metadata = { title: "Desktop & tablet" };
export default async function Page() {
  const rows = await installations();
  const phone =
    process.env.SUPER_ADMIN_WHATSAPP?.replace(/\D/g, "") ||
    getSalesWhatsAppNumber();
  return (
    <>
      <PageHeader
        title="Desktop & tablet"
        description="Hubungi Admin OMZETARA untuk meminta QR aktivasi per perangkat."
        actions={
          <>
            <WindowsDownload compact />
            {phone ? (
              <a
                className="text-sm underline"
                href={
                  "https://wa.me/" +
                  phone +
                  "?text=Mohon%20aktivasi%20aplikasi%20kasir"
                }
              >
                WhatsApp +{phone}
              </a>
            ) : (
              "Nomor Admin OMZETARA belum diatur"
            )}
          </>
        }
      />
      <Connections initial={rows} />
      <AppQrisSettings />
      <QueueSettings />
    </>
  );
}
