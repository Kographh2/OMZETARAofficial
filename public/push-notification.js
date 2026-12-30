/* OMZETARA · Web Push */
async function orderSound(url, kind) {
  if (!kind) return false;
  const tabs = await self.clients.matchAll({
    type: "window",
    includeUncontrolled: true,
  });
  const tab = tabs
    .filter((c) => new URL(c.url).pathname === url)
    .sort(
      (a, b) =>
        Number(b.focused) - Number(a.focused) ||
        Number(b.visibilityState === "visible") -
          Number(a.visibilityState === "visible"),
    )[0];
  if (!tab) return false;
  return new Promise((resolve) => {
    const channel = new MessageChannel();
    const until = Date.now() + 1200;
    function finish(ok) {
      clearTimeout(timer);
      channel.port1.close();
      resolve(ok);
    }
    const timer = setTimeout(() => finish(false), 1200);
    channel.port1.onmessage = (event) => finish(event.data === true);
    tab.postMessage({ type: "oz-order-sound", kind, until }, [channel.port2]);
  });
}
self.addEventListener("push", (event) => {
  if (!event.data) return;
  const { body, url, tag, kind } = event.data.json();
  if (!/^\/order\/[a-z0-9-]+\/status\/[a-f0-9-]{36}$/i.test(url)) return;
  event.waitUntil(
    (async () => {
      const played = await orderSound(url, kind).catch(() => false);
      await self.registration.showNotification("OMZETARA", {
        body,
        tag,
        icon: "/brand/omzetara-mark.png",
        data: { url },
        ...(played ? { silent: true } : {}),
      });
    })(),
  );
});
self.addEventListener("notificationclick", (event) => {
  const path = event.notification.data?.url;
  if (!path || !/^\/order\/[a-z0-9-]+\/status\/[a-f0-9-]{36}$/i.test(path))
    return;
  event.notification.close();
  event.waitUntil(
    (async () => {
      const target = new URL(path, self.location.origin);
      const tabs = await self.clients.matchAll({
        type: "window",
        includeUncontrolled: true,
      });
      const tab = tabs.find(
        (client) => new URL(client.url).pathname === target.pathname,
      );
      return tab ? tab.focus() : self.clients.openWindow(target.href);
    })(),
  );
});
