/* Muhūrta service worker (10x Notification Engine).
 * - App shell: HTML navigations are network-first and cached, so the app opens offline.
 * - Static build assets: cache-first (content-hashed).
 * - Never caches /api or /auth responses, and never answers with the manifest.
 * - Web Push: shows rich notifications (icon, 96x96 monochrome badge, image, actions),
 *   updates App Badge API, handles "quiet_today" directly from the notification shade,
 *   and deep-links taps into the exact screen while reusing an open app window.
 */
const VERSION = "v6";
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
const APP_PAGES = ["/today", "/me", "/decode", "/life", "/timing", "/forecast", "/past", "/ask", "/bond", "/settings", "/traditions", "/plans"];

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
    if (response.ok && !response.redirected && isAppPage(url.pathname)) {
      const cache = await caches.open(PAGE_CACHE);
      cache.put(url.pathname, response.clone());
    }
    return response;
  } catch {
    const cache = await caches.open(PAGE_CACHE);
    const exact = await cache.match(url.pathname);
    if (exact) return exact;
    if (isAppPage(url.pathname)) {
      const shell =
        (await cache.match("/me")) || (await cache.match("/decode")) || (await cache.match("/today"));
      if (shell) return shell;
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
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/auth")) return;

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
  title: "Muhūrta",
  body: "Open today's timing.",
  url: "/today",
};

function sameOriginPath(raw) {
  try {
    const u = new URL(raw || "/today", self.location.origin);
    return u.origin === self.location.origin ? u.pathname + u.search + u.hash : "/today";
  } catch {
    return "/today";
  }
}

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = { body: event.data ? event.data.text() : "" };
  }
  const title = data.title || PUSH_FALLBACK.title;
  const url = sameOriginPath(data.url || PUSH_FALLBACK.url);
  const actions = Array.isArray(data.actions) ? data.actions.slice(0, 2) : [];
  const options = {
    body: data.body || PUSH_FALLBACK.body,
    icon: data.icon || "/icons/icon-192.png",
    badge: data.badge || "/icons/badge-mono-96.png",
    tag: data.tag || "muh-daily",
    renotify: Boolean(data.renotify),
    lang: data.lang || "en",
    timestamp: data.timestamp || Date.now(),
    vibrate: [80, 40, 80],
    data: {
      url,
      kind: data.kind || "",
      nid: typeof data.nid === "string" ? data.nid : "",
      sid: typeof data.sid === "string" ? data.sid : "",
      actions: Object.fromEntries(actions.map((a) => [a.action, sameOriginPath(a.url)])),
    },
    actions: actions.map((a) => ({ action: a.action, title: a.title })),
  };
  if (typeof data.image === "string" && data.image) options.image = data.image;

  event.waitUntil(
    (async () => {
      if (self.navigator && typeof self.navigator.setAppBadge === "function") {
        try {
          await self.navigator.setAppBadge(1);
        } catch {
          /* ignore unsupported badge */
        }
      }
      await self.registration.showNotification(title, options);
    })(),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const d = event.notification.data || {};
  const action = event.action || "open";
  const target = (event.action && d.actions && d.actions[event.action]) || d.url || "/today";

  const track = d.nid && d.sid
    ? fetch("/api/public/push-click", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sid: d.sid, nid: d.nid, action }),
      keepalive: true,
    }).catch(() => {})
    : Promise.resolve();

  const clearBadge = self.navigator && typeof self.navigator.clearAppBadge === "function"
    ? self.navigator.clearAppBadge().catch(() => {})
    : Promise.resolve();

  // "Quiet today" snoozes the subscription server-side right from the shade — no need to open the app.
  if (action === "quiet_today") {
    event.waitUntil(Promise.all([track, clearBadge]));
    return;
  }

  event.waitUntil(
    (async () => {
      await Promise.all([
        clearBadge,
        Promise.race([track, new Promise((r) => setTimeout(r, 1500))]),
      ]);
      const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of all) {
        if (new URL(client.url).origin !== self.location.origin) continue;
        try {
          await client.focus();
          client.postMessage({ type: "muh-navigate", url: target });
          if ("navigate" in client) return await client.navigate(target);
          return;
        } catch {
          /* fall through to openWindow */
        }
      }
      await self.clients.openWindow(target);
    })(),
  );
});

// Browser rotated the subscription: re-subscribe with the same key and tell the app to save it.
self.addEventListener("pushsubscriptionchange", (event) => {
  event.waitUntil(
    (async () => {
      const options = event.oldSubscription && event.oldSubscription.options;
      if (!options || !options.applicationServerKey) return;
      const sub = await self.registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: options.applicationServerKey,
      });
      const all = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of all) client.postMessage({ type: "muh-push-resubscribed", subscription: sub.toJSON() });
    })(),
  );
});
