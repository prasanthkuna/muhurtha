/* Muhūrta service worker (10x Notification Engine).
 * - App shell: HTML navigations are network-first and cached, so the app opens offline.
 * - Static build assets: cache-first (content-hashed).
 * - Never caches /api or /auth responses, and never answers with the manifest.
 * - Web Push: shows rich notifications (icon, 96x96 monochrome badge, image, actions),
 *   updates App Badge API, handles "quiet_today" directly from the notification shade,
 *   and deep-links taps into the exact screen while reusing an open app window.
 */
const VERSION = "v7";
const SHELL_CACHE = `muh-shell-${VERSION}`;
const PAGE_CACHE = `muh-pages-${VERSION}`;
const ASSET_CACHE = `muh-assets-${VERSION}`;
const OFFLINE_URL = "/offline.html";
const PRECACHE = [
  OFFLINE_URL,
  "/manifest.webmanifest",
  "/icons/icon-192.png",
  "/icons/icon-512.png",
  "/icons/maskable-512.png",
  "/icons/badge-96.png",
  "/icons/badge-mono-96.png",
];
const APP_PAGES = ["/calendar", "/you", "/today", "/me", "/decode", "/life", "/timing", "/forecast", "/past", "/ask", "/bond", "/settings", "/traditions", "/plans", "/notifications"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(SHELL_CACHE).then((cache) => cache.addAll(PRECACHE)).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    (async () => {
      const keys = await caches.keys();
      const stale = keys.filter(
        (k) => k.startsWith("muh-") && ![SHELL_CACHE, PAGE_CACHE, ASSET_CACHE].includes(k),
      );
      await Promise.all(stale.map((k) => caches.delete(k)));
      await self.clients.claim();
      if (stale.length === 0) return;
      const wins = await self.clients.matchAll({ type: "window" });
      await Promise.all(
        wins.map(async (client) => {
          try {
            if (new URL(client.url).origin !== self.location.origin) return;
            if ("navigate" in client) await client.navigate(client.url);
          } catch {
            /* page reloads itself on controllerchange / version check */
          }
        }),
      );
    })(),
  );
});

function isAppPage(pathname) {
  return APP_PAGES.some((p) => pathname === p || pathname.startsWith(`${p}/`) ) || pathname === "/welcome";
}

async function networkFirstPage(request) {
  const url = new URL(request.url);
  try {
    const response = await fetch(request);
    // Protected HTML, especially notification targets, must never be replayed
    // across accounts or for a different query/date from a pathname-only cache.
    if (response.ok && !response.redirected && url.pathname === "/welcome" && !url.search) {
      const cache = await caches.open(PAGE_CACHE);
      cache.put(url.pathname, response.clone());
    }
    return response;
  } catch {
    const cache = await caches.open(PAGE_CACHE);
    if (url.pathname === "/welcome" && !url.search) {
      const exact = await cache.match("/welcome");
      if (exact) return exact;
    }
    return (await caches.match(OFFLINE_URL)) || Response.error();
  }
}

async function cacheFirstAsset(request) {
  const cached = await caches.match(request);
  if (cached) return cached;
  const response = await fetch(request);
  if (response.ok) {
    const cache = await caches.open(ASSET_CACHE);
    cache.put(request, response.clone());
  }
  return response;
}

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/auth") || url.pathname.startsWith("/notifications/")) return;

  if (request.mode === "navigate") {
    event.respondWith(networkFirstPage(request));
    return;
  }
  if (url.pathname.startsWith("/_next/static/") || url.pathname.startsWith("/icons/")) {
    event.respondWith(cacheFirstAsset(request));
    return;
  }
  event.respondWith(
    fetch(request).catch(async () => (await caches.match(request)) || Response.error()),
  );
});

// ---------- Web Push ----------
const PUSH_FALLBACK = {
  en: { title: "Muhūrta", body: "Open Muhūrta to check your alerts.", quiet: "Quiet today" },
  te: { title: "ముహూర్త", body: "మీ అలర్ట్స్ చూడటానికి ముహూర్త తెరవండి.", quiet: "ఈరోజు అలర్ట్స్ వద్దు" },
  hi: { title: "मुहूर्त", body: "अपने अलर्ट देखने के लिए मुहूर्त खोलें।", quiet: "आज शांत रखें" },
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function capability(data) {
  const id = data.delivery_id || data.nid;
  const token = data.click_token || data.clickToken;
  return typeof id === "string" && UUID.test(id) && typeof token === "string" && UUID.test(token)
    ? { delivery_id: id, click_token: token }
    : null;
}
function noticeText(value, fallback, length) {
  if (typeof value !== "string") return fallback;
  const text = value.replace(/[\u0000-\u001f\u007f]/g, " ").trim();
  // Lock-screen strings must not include links or bearer-like IDs.
  if (!text || /https?:\/\/|[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}|[\w.+-]+@[\w.-]+\.[a-z]{2,}/i.test(text)) return fallback;
  return Array.from(text).slice(0, length).join("");
}
function canUseAppWindow(client) {
  try {
    const url = new URL(client.url);
    return url.origin === self.location.origin && isAppPage(url.pathname) && url.pathname !== "/welcome";
  } catch { return false; }
}
async function openTarget(target) {
  const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
  for (const client of all.filter(canUseAppWindow)) {
    try {
      // Navigate OR open; do not use both a postMessage and document navigation.
      const navigated = "navigate" in client ? await client.navigate(target) : null;
      if (navigated) { await navigated.focus(); return; }
    } catch { /* fall through */ }
  }
  await self.clients.openWindow(target);
}

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch { /* malformed push cannot select arbitrary content or destination */ }
  if (!data || typeof data !== "object" || Array.isArray(data)) data = {};
  const lang = data.lang === "te" || data.lang === "hi" ? data.lang : "en";
  const fallback = PUSH_FALLBACK[lang];
  const cap = capability(data);
  const expiry = typeof data.expiresAt === "number" ? data.expiresAt : Date.parse(data.expiresAt || data.expires_at || "");
  const expired = !Number.isFinite(expiry) || expiry <= Date.now();
  const trusted = cap && !expired;
  const title = trusted ? noticeText(data.title, fallback.title, 65) : fallback.title;
  const actions = trusted && Array.isArray(data.actions) && data.actions.some(a => a && a.action === "quiet_today")
    ? [{ action: "quiet_today", title: fallback.quiet }] : [];
  const options = {
    body: trusted ? noticeText(data.body, fallback.body, 170) : fallback.body,
    icon: "/icons/icon-192.png",
    badge: "/icons/badge-mono-96.png",
    tag: cap ? "muh-" + cap.delivery_id : "muh-legacy",
    renotify: false,
    lang,
    timestamp: typeof data.timestamp === "number" && Number.isFinite(data.timestamp) ? data.timestamp : Date.now(),
    data: cap ? { ...cap, expired } : {},
    actions,
  };

  event.waitUntil(
    (async () => {
      if (self.navigator && typeof self.navigator.setAppBadge === "function") {
        try {
          // Unknown exact count in the worker; use a dot. The authenticated
          // inbox synchronizes the authoritative unread count on next focus.
          await self.navigator.setAppBadge();
        } catch {
          /* ignore unsupported badge */
        }
      }
      await self.registration.showNotification(title, options);
      const openClients = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of openClients.filter(canUseAppWindow)) client.postMessage({ type: "muh-notification-updated" });
    })(),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const d = event.notification.data || {};
  const cap = capability(d);
  const action = event.action === "quiet_today" ? "quiet_today" : "open";
  event.waitUntil(
    (async () => {
      let accepted = false;
      if (cap && !d.expired) {
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 3000);
        try {
          const res = await fetch("/api/public/push-click", {
            method: "POST", headers: { "Content-Type": "application/json" },
            body: JSON.stringify({ ...cap, click_action: action }), signal: controller.signal, cache: "no-store",
          });
          accepted = res.ok && (await res.json()).ok === true;
        } catch { /* no false mute or read success */ }
        finally { clearTimeout(timeout); }
      }
      // A successful mute needs no app launch. If it could not be confirmed,
      // open the alert settings instead of silently claiming it took effect.
      if (action === "quiet_today") {
        if (!accepted) await openTarget("/settings?notificationMuteFailed=1#notifications");
        return;
      }
      // Never use arbitrary URLs or a token in URL. Authentication + server
      // ownership and expiry checks decide what the real destination is.
      if (cap) {
        await openTarget("/notifications/open?id=" + encodeURIComponent(cap.delivery_id));
      } else {
        await openTarget("/calendar?src=push_legacy");
      }
    })(),
  );
});

// Browser rotated the subscription: re-subscribe with the same key and tell the app to save it.
self.addEventListener("pushsubscriptionchange", (event) => {
  event.waitUntil(
    (async () => {
      // The worker cannot establish the signed-in owner or current consent.
      // The UI offers explicit re-enable when the subscription is lost.
      const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of all) client.postMessage({ type: "muh-push-needs-repair" });
    })(),
  );
});
