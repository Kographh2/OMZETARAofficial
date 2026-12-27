import { useState } from "react";
import { autoPrintEnabled, printKey } from "../lib/pos/receipt";

export function AutoPrintSetting({ tenantId }: { tenantId: string }) {
  const [enabled, setEnabled] = useState(() => autoPrintEnabled(tenantId));
  const [error, setError] = useState(false);
  return (
    <span style={{display:"block", marginTop:8}}>
      <label style={{display:"flex", alignItems:"center", gap:6}}>
        <input type="checkbox" checked={enabled} style={{width:16,height:16}}
          onChange={event => {
            const next = event.currentTarget.checked;
            try {
              localStorage.setItem(printKey(tenantId), next ? "1" : "0");
              setEnabled(next);
              setError(false);
            } catch {
              setError(true);
            }
          }} />
        Buka dialog cetak setelah lunas
      </label>
      {error && <span role="alert">Pengaturan gagal disimpan. Gunakan tombol Cetak struk.</span>}
    </span>
  );
}
