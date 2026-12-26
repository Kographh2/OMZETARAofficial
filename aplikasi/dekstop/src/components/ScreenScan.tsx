import { useEffect, useRef, useState } from "react";
import { apiRequest } from "../lib/api/client";
export type Scanner = { mid?: string; tenantId: string; token: string };
export function ScreenScan({
  auth,
  kind,
  read,
}: {
  auth: Scanner;
  kind: "order" | "reward" | "member";
  read: (code: string) => void;
}) {
  const [active, set] = useState(false),
    [error, say] = useState("");
  const callback = useRef(read);
  callback.current = read;
  const { token, tenantId, mid } = auth;
  useEffect(() => {
    if (!active || !mid) return;
    let stopped = false,
      ticket: string | undefined,
      timer: ReturnType<typeof setTimeout>;
    const request = (action: string) =>
      apiRequest<{ ticket: string; result?: string }>("/v1/display-scan", {
        method: "POST",
        token,
        tenantId,
        body: { mid, action, kind, ticket },
      });
    function cancel() {
      if (ticket) void request("cancel").catch(() => {});
    }
    async function poll() {
      try {
        const result = await request(ticket ? "read" : "start");
        ticket = result.ticket;
        if (stopped) {
          cancel();
          return;
        }
        if (result.result) {
          ticket = undefined;
          set(false);
          callback.current(result.result);
          return;
        }
        timer = setTimeout(poll, 1800);
      } catch {
        if (!stopped) {
          set(false);
          say("Periksa layar QRIS atau masukkan kode secara manual.");
        }
      }
    }
    void poll();
    return () => {
      stopped = true;
      clearTimeout(timer);
      cancel();
    };
  }, [active, mid, tenantId, token, kind]);
  if (!mid) return null;
  return (
    <div className="no-print">
      <button
        className="btn btn-secondary"
        type="button"
        onClick={() => {
          say("");
          set(!active);
        }}
      >
        {active ? "Batalkan pemindaian" : "Pindai lewat layar QRIS"}
      </button>
      {error}
    </div>
  );
}
