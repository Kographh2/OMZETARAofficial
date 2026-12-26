import { Download } from "lucide-react";
import { buttonClass } from "@/components/ui/button";
import release from "@/lib/windows-release.json";

export function WindowsDownload({ compact = false }: { compact?: boolean }) {
  return (
    <a
      className={buttonClass("primary", compact ? "md" : "lg")}
      href={`/downloads/${release.name}?v=${release.sha256.slice(0, 12)}`}
      download={release.name}
    >
      <Download size={18} aria-hidden /> Unduh untuk Windows
    </a>
  );
}
