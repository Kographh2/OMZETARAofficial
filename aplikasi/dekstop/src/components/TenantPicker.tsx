import logo from "../../../../public/brand/omzetara-wordmark.svg";
import { Button, Alert, Card } from "./ui";
import type { AccessEntry } from "../types/api";

export function TenantPicker({
  entries,
  onPick,
  busy,
  error,
}: {
  entries: AccessEntry[];
  onPick: (entry: AccessEntry) => void;
  busy: boolean;
  error: string | null;
}) {
  return (
    <main className="picker-page">
      <Card className="picker-card">
        <img className="page-logo" src={logo} width="156" alt="OMZETARA"/>
        <h1>Pilih toko</h1>
        <p className="muted">
          Akun kasir ini memiliki akses ke lebih dari satu toko. Pilih toko yang Anda tanggung.
        </p>

        {error ? <Alert tone="error">{error}</Alert> : null}

        <div className="picker-list">
          {entries.map((entry) => (
            <button
              key={entry.id}
              type="button"
              className="picker-item"
              onClick={() => onPick(entry)}
              disabled={busy}
            >
              <span>
                <strong>{entry.name ?? entry.slug ?? entry.id}</strong>
                <small>
                  {entry.role}
                  {entry.status && entry.status !== "active" ? ` • ${entry.status}` : ""}
                </small>
              </span>
              <span aria-hidden="true">→</span>
            </button>
          ))}
        </div>

        <Button variant="ghost" className="btn-block" onClick={() => onPick(entries[0]!)} disabled={busy || entries.length === 0}>
          Pakai toko pertama
        </Button>
      </Card>
    </main>
  );
}