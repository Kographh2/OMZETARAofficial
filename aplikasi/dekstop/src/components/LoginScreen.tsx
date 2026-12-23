import { useState } from "react";
import { Button, Alert } from "./ui";

export function LoginScreen({
  onLogin,
  busy,
  error,
  notice,
}: {
  onLogin: (email: string, password: string) => Promise<void>;
  busy: boolean;
  error: string | null;
  notice: string | null;
}) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  return (
    <main className="auth-page">
      <div className="auth-card">
        <div className="brand-mark" aria-hidden="true">
          <span className="brand-o">O</span>
          <span className="brand-word">
            OMZETARA
            <small>Urusan jualan, beres.</small>
          </span>
        </div>
        <h1>Kasir</h1>
        <p className="muted">
          Masuk dengan akun kasir OMZETARA. Aplikasi ini hanya untuk kasir.
        </p>

        {notice ? <Alert tone="info">{notice}</Alert> : null}
        {error ? <Alert tone="error">{error}</Alert> : null}

        <form
          onSubmit={(event) => {
            event.preventDefault();
            void onLogin(email.trim(), password);
          }}
        >
          <label className="field">
            <span>Email</span>
            <input
              type="email"
              autoComplete="username"
              value={email}
              onChange={(event) => setEmail(event.target.value)}
              placeholder="kasir@toko.id"
              required
              disabled={busy}
            />
          </label>
          <label className="field">
            <span>Kata sandi</span>
            <input
              type="password"
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              required
              disabled={busy}
            />
          </label>
          <Button type="submit" busy={busy} className="btn-block">
            {busy ? "Masuk..." : "Masuk"}
          </Button>
        </form>

        <p className="fineprint">
          Kata sandi tidak disimpan di browser. Token disimpan di secure storage OS.
        </p>
      </div>
    </main>
  );
}