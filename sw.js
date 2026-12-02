// Offline-Unterstützung für die Anwesenheits-App der JF Mengeringhausen.
// Speichert nur die App selbst (Seite, Symbole, Bibliotheken), niemals Daten aus Supabase.
const CACHE = "jf-app-v3";
const SHELL = ["./", "index.html", "manifest.webmanifest", "icon-192.png", "icon-512.png", "apple-touch-icon.png"];

self.addEventListener("install", e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.hostname.endsWith("supabase.co")) return;          // Datenbank nie zwischenspeichern

  // App-Seite: zuerst Netz (damit Updates sofort ankommen), offline aus dem Speicher
  if (req.mode === "navigate" || (url.origin === location.origin && url.pathname.endsWith(".html"))) {
    e.respondWith(
      fetch(req).then(res => { const copy = res.clone(); caches.open(CACHE).then(c => c.put("index.html", copy)); return res; })
                .catch(() => caches.match("index.html").then(r => r || caches.match("./")))
    );
    return;
  }

  // Bibliotheken, Schriften, Symbole: aus dem Speicher, im Hintergrund auffrischen
  const cacheable = url.origin === location.origin || url.hostname === "cdn.jsdelivr.net" ||
                    url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com";
  if (!cacheable) return;
  e.respondWith(
    caches.match(req).then(hit => {
      const net = fetch(req).then(res => {
        if (res && (res.ok || res.type === "opaque")) { const copy = res.clone(); caches.open(CACHE).then(c => c.put(req, copy)); }
        return res;
      }).catch(() => hit);
      return hit || net;
    })
  );
});
