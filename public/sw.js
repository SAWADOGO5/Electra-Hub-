// Programme discret du navigateur : il reçoit les notifications, même quand VELORA est fermé.
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

const pages = () => self.clients.matchAll({ type: "window", includeUncontrolled: true });

self.addEventListener("push", (event) => {
  event.waitUntil(
    (async () => {
      const message = event.data ? event.data.json() : {};
      const visible = (await pages()).filter((page) => page.visibilityState === "visible");
      // VELORA est à l'écran : la pastille et le son de l'application suffisent.
      if (visible.length && !message.always) {
        visible.forEach((page) => page.postMessage("notification"));
        return;
      }
      await self.registration.showNotification(message.title || "VELORA", {
        body: message.body || "Vous avez une nouvelle notification.",
        icon: "/icons/velora-192.png",
        badge: "/icons/velora-badge-96.png",
        tag: message.tag,
        lang: "fr",
        data: { url: message.url || "/notifications" },
      });
    })(),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(event.notification.data?.url || "/notifications", self.location.origin);
  if (url.origin !== self.location.origin) return;
  event.waitUntil(
    (async () => {
      const [page] = await pages();
      if (page) {
        try {
          await page.focus();
          await page.navigate(url.href);
          return;
        } catch {
          // La page ne peut pas être réutilisée : on en ouvre une autre.
        }
      }
      await self.clients.openWindow(url.href);
    })(),
  );
});
