import {Release} from "./Release";
import { useEffect, useState } from "react";
import { invoke } from "@tauri-apps/api/core";
import App from "./App";
import { ApiError, apiRequest, setInstallation } from "./lib/api/client";
import {MotionLogo} from "../../../src/components/brand-opening";

const platform = import.meta.env.MODE === "tablet" ? "tablet" : "desktop";
declare const __CONTACT__: string;
const phone = String(
  import.meta.env.VITE_SUPER_ADMIN_WHATSAPP || __CONTACT__,
).replace(/\D/g, "");
const native = "__TAURI_INTERNALS__" in window;
const storage = {
  service: "id.omzetara.desktop",
  key: "installation_" + platform,
};

async function load() {
  if (!native) return localStorage.getItem(storage.key);
  return invoke<string>("secret_get", storage).catch(() => null);
}

export default function Activation() {
  const [active, setActive] = useState(false);
  const [busy, setBusy] = useState(true);
  const [error, setError] = useState("");
  const [retry, setRetry] = useState(false);
  const [ready, setReady] = useState(false);

  async function start(pin?: string) {
    setBusy(true);
    setError("");
    setRetry(false);
    try {
      let token = await load();
      if (pin) {
        const result = await apiRequest<{ token: string }>(
          "/v1/installations/activate",
          {
            method: "POST",
            body: { platform, pin },
          },
        );
        token = result.token;
        if (native) await invoke("secret_set", { ...storage, value: token });
        else localStorage.setItem(storage.key, token);
      }
      if (!token) {
        if (native) {
          const health = await apiRequest<{status:string;database:string}>("/health/ready");
          if (health.status !== "ready" || health.database !== "up") {
            throw new ApiError("NOT_READY","Database belum siap. Coba lagi.",503);
          }
          setReady(true);
        }
        return;
      }
      const scope = await apiRequest<{ tenant_id: string; branch_id: string }>(
        "/v1/installations/check",
        {
          method: "POST",
          body: { platform },
          device: token,
        },
      );
      setInstallation({ ...scope, token });
      setActive(true);
    } catch (reason) {
      setError(
        reason instanceof ApiError
          ? reason.message
          : "Penyimpanan perangkat gagal. Hubungi admin cabang.",
      );
      setRetry(reason instanceof ApiError && (reason.status === 0 || reason.status >= 500));
    } finally {
      setBusy(false);
    }
  }
  useEffect(() => {
    void start();
  }, []);
  if (active) return <App />;
  return (
    <main className="auth-page">
      <Release compact blocked={false}/>
      <div className="auth-card">
        <MotionLogo className="page-logo"/>
        <h1>Aktivasi {platform}</h1>
        <p className="muted">
          Hubungi Admin OMZETARA untuk meminta QR. Admin cabang membuka QR di
          dashboard dan memberikan kode 8 angka.
        </p>
        {phone ? (
          <a
            href={
              "https://wa.me/" + phone + "?text=Mohon%20aktivasi%20" + platform
            }
            target="_blank"
            rel="noreferrer"
          >
            WhatsApp Admin OMZETARA +{phone}
          </a>
        ) : (
          <p>
            Minta kontak Admin OMZETARA melalui menu Desktop &amp; tablet di
            dashboard.
          </p>
        )}
        {ready && !error && <p role="status" className="connection-ready">API terhubung</p>}
        {error && (
          <p className="field-error connection-error" role="alert">
            {error}
          </p>
        )}
        {busy ? (
          <p role="status">Memeriksa aktivasi…</p>
        ) : retry ? (
          <button className="btn btn-primary" onClick={() => void start()}>
            Periksa kembali
          </button>
        ) : (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void start(String(new FormData(e.currentTarget).get("pin")));
            }}
          >
            <label className="field">
              <span>Kode perangkat</span>
              <input
                required
                name="pin"
                inputMode="numeric"
                autoComplete="one-time-code"
                pattern="[0-9]{8}"
                maxLength={8}
              />
            </label>
            <button className="btn btn-primary">Aktifkan aplikasi</button>
          </form>
        )}
      </div>
    </main>
  );
}
