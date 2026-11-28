// Network-first; falls back to cache so Today opens offline with the last data.
const C = "hd-v18.11";
self.addEventListener("install", (e) => { self.skipWaiting(); e.waitUntil(caches.open(C).then((c) => c.addAll(["/", "/app.js", "/model.js", "/lift.js", "/ui.js", "/insights.js", "/patterns.js", "/coach.js", "/story.js", "/plan.js", "/styles.css", "/icon.svg"]))); });
self.addEventListener("activate", (e) => e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== C).map((k) => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener("fetch", (e) => {
  const u = new URL(e.request.url);
  if (e.request.method !== "GET" || u.origin !== location.origin || u.pathname.startsWith("/api/")) return; // data: app keeps its own copy; map tiles and libraries: browser cache
  e.respondWith(fetch(e.request).then((r) => { const cp = r.clone(); caches.open(C).then((c) => c.put(e.request, cp)); return r; }).catch(() => caches.match(e.request).then((m) => m || caches.match("/"))));
});

// ---------- Web Push (v10.0) ----------
// The Worker sends {title, body, url, actions:[{action,title,url}], type, id, n}. Ember's code writes all of it (no AI).
// "shown" and "clicked" go back to the delivery log with the push's one-off nonce (no view token in here).
const seen = (d, ev) => (d && d.id ? fetch("/api/push/seen", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ id: d.id, n: d.n, ev }) }).catch(() => {}) : Promise.resolve());
self.addEventListener("push", (e) => {
  let d = {}; try { d = e.data ? e.data.json() : {}; } catch { d = { title: "Ember", body: e.data ? e.data.text() : "" }; }
  const opts = { body: d.body || "", icon: "/icon-192.png", badge: "/badge-96.png", tag: d.type || "ember", renotify: true, data: d,
    actions: (d.actions || []).slice(0, 2).map((a) => ({ action: a.action, title: a.title })) };
  e.waitUntil(self.registration.showNotification(d.title || "Ember", opts).then(() => seen(d, "shown")));
});
self.addEventListener("notificationclick", (e) => {
  const d = e.notification.data || {}; e.notification.close();
  const a = (d.actions || []).find((x) => x.action === e.action), url = new URL((a && a.url) || d.url || "/", self.location.origin).href;
  e.waitUntil(Promise.all([seen(d, "clicked"), self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((cs) => {
    // Reuse an open Ember window, otherwise open the page fresh. v16.0: either way the page lands as an entry Ember didn't make
    // (no { d } state), so it counts as depth 0 and its Back goes to the page's own tab, never to whatever the window showed
    // before. Push URLs are /#<page>?coach=<kind>: the page with the coach on top.
    const w = cs.find((c) => new URL(c.url).origin === self.location.origin);
    if (w) return w.focus().then((f) => (f || w).navigate(url)).catch(() => self.clients.openWindow(url));
    return self.clients.openWindow(url);
  })]));
});
