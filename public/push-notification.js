/* OMZETARA · Web Push */
self.addEventListener("push", event => {
  if (!event.data) return;
  const {body, url, tag} = event.data.json();
  if (!/^\/order\/[a-z0-9-]+\/status\/[a-f0-9-]{36}$/i.test(url)) return;
  event.waitUntil(self.registration.showNotification("OMZETARA", {
    body, tag, icon:"/brand/omzetara-mark.png", data:{url}
  }));
});
self.addEventListener("notificationclick", event => {
  const path = event.notification.data?.url;
  if (!path || !/^\/order\/[a-z0-9-]+\/status\/[a-f0-9-]{36}$/i.test(path)) return;
  event.notification.close();
  event.waitUntil((async()=>{
    const target = new URL(path,self.location.origin);
    const tabs = await self.clients.matchAll({type:"window",includeUncontrolled:true});
    const tab = tabs.find(client => new URL(client.url).pathname === target.pathname);
    return tab ? tab.focus() : self.clients.openWindow(target.href);
  })());
});
