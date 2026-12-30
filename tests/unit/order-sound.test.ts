import { it, expect } from "vitest";
import { readFileSync } from "node:fs";
import { runInNewContext } from "node:vm";

const script = readFileSync("public/push-notification.js", "utf8");
const url = "/order/kopi/status/00000000-0000-0000-0000-000000000000";
async function push(answer: boolean | null, path = url) {
  let sent: NotificationOptions | undefined;
  let called = false;
  let notify!: (event: unknown) => void;
  const tab = {
    url: "https://example.org" + path,
    postMessage: (_: unknown, [port]: MessagePort[]) => {
      called = true;
      port.postMessage(answer);
      port.close();
    },
  };
  const self = {
    addEventListener: (name: string, fn: typeof notify) => {
      if (name === "push") notify = fn;
    },
    clients: { matchAll: async () => (answer === null ? [] : [tab]) },
    registration: {
      showNotification: async (_: string, options: NotificationOptions) => {
        sent = options;
      },
    },
  };
  runInNewContext(script, {
    self,
    URL,
    MessageChannel,
    setTimeout,
    clearTimeout,
  });
  let pending: Promise<void> | undefined;
  notify({
    data: { json: () => ({ url, kind: "ready", body: "Siap" }) },
    waitUntil: (p: Promise<void>) => {
      pending = p;
    },
  });
  await pending;
  return { called, silent: sent?.silent, body: sent?.body };
}
it("silences only when Wastra starts", async () => {
  expect(await push(true)).toEqual({
    called: true,
    silent: true,
    body: "Siap",
  });
  expect(await push(false)).toEqual({
    called: true,
    silent: undefined,
    body: "Siap",
  });
});
it("keeps device defaults with no matching order", async () => {
  for (const r of [await push(null), await push(true, url + "1")])
    expect(r).toEqual({ called: false, silent: undefined, body: "Siap" });
});
