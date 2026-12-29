/* X-MOOD PLATFORM PWA worker: safe static caching; dynamic/private data stays network-only. */
const XMOOD_CACHE_PREFIX = "x-mood-platform-static-";
const XMOOD_CACHE_NAME = "x-mood-platform-static-v1";
const XMOOD_OFFLINE_URL = "/offline.html";
const XMOOD_STATIC_PREFIXES = ["/assets/", "/canvaskit/", "/icons/"];

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(XMOOD_CACHE_NAME);
    await cache.add(XMOOD_OFFLINE_URL);
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter((key) => key.startsWith(XMOOD_CACHE_PREFIX) && key !== XMOOD_CACHE_NAME)
      .map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/__/") ||
      url.pathname.startsWith("/api/") ||
      url.pathname.startsWith("/functions/") ||
      url.pathname.startsWith("/firestore/") ||
      url.pathname.startsWith("/storage/")) return;
  if (request.mode === "navigate") {
    event.respondWith(fetch(request).catch(async () =>
      (await caches.match(XMOOD_OFFLINE_URL)) || Response.error()));
    return;
  }
  if (XMOOD_STATIC_PREFIXES.some((prefix) => url.pathname.startsWith(prefix))) {
    event.respondWith((async () => {
      const cache = await caches.open(XMOOD_CACHE_NAME);
      try {
        const response = await fetch(request);
        const cacheControl = response.headers.get("Cache-Control") || "";
        if (response.ok && response.type === "basic" && !/no-store/i.test(cacheControl)) {
          await cache.put(request, response.clone());
        }
        return response;
      } catch (_) {
        return (await cache.match(request)) || Response.error();
      }
    })());
  }
});

/* The exact Production Web registration is supplied by the verified build.
 * Hosting site association is not relied upon for app identity. This file is
 * public client configuration, generated after build; no server credential
 * or service-account key belongs in it. If messaging initialization is
 * unavailable, retain the PWA's offline/navigation support. */
// Handle only notifications created by this worker, before importing FCM.
self.addEventListener('notificationclick', (event) => {
  if (event.notification.data?.xMoodGenericNotification !== true) return;
  event.stopImmediatePropagation();
  event.notification.close();
  event.waitUntil((async () => {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    const existing = windows.find((client) => {
      try { return new URL(client.url).origin === self.location.origin && typeof client.focus === 'function'; }
      catch (_) { return false; }
    });
    if (existing) return existing.focus();
    return self.clients.openWindow('/');
  })());
});

try {
  importScripts('/__/firebase/10.13.0/firebase-app-compat.js');
  importScripts('/__/firebase/10.13.0/firebase-messaging-compat.js');
  importScripts('/firebase-web-config.js');
  if (!self.XMOOD_FIREBASE_WEB_CONFIG) throw new Error('Production Web Firebase configuration missing');
  if (!firebase.apps.length) firebase.initializeApp(self.XMOOD_FIREBASE_WEB_CONFIG);
} catch (error) {
  console.warn('X-MOOD PLATFORM background messaging initialization is unavailable');
}

if (typeof firebase !== 'undefined' && firebase.apps.length > 0 && firebase.messaging) {
  firebase.messaging.isSupported().then((supported) => {
    if (!supported) return;
    const messaging = firebase.messaging();
    messaging.onBackgroundMessage((payload) => {
      // FCM already displays notification/data+notification messages in the
      // background. Displaying them here as well duplicates user alerts.
      if (payload?.notification) return;
      // Data-only messages are displayed with a generic, content-free preview.
      // No identifiers, arbitrary payload fields, or URLs enter notification
      // metadata; authenticated app state resolves the relevant inbox on open.
      return self.registration.showNotification('إشعار جديد من X-MOOD PLATFORM', {
        body: 'لديك تحديث جديد. افتح X-MOOD PLATFORM لمتابعته.',
        icon: '/icons/x-mood-192.png',
        data: { xMoodGenericNotification: true },
        tag: 'x-mood-platform-notification',
        renotify: false,
      });
    });
  }).catch((error) => {
    console.warn('X-MOOD PLATFORM background messaging is unavailable');
  });
}
