// Service worker SIGAP: aplikasi tetap terbuka tanpa internet.
// - Halaman (navigasi): coba jaringan dulu, kalau offline pakai index.html tersimpan.
// - File build (/assets/*), ikon, manifest: ambil dari cache dulu.
// - Supabase, /api dan domain lain: tidak disentuh (dikelola aplikasi lewat antrian offline).
const VERSI = "sigap-v1";
const SHELL = ["/", "/index.html", "/manifest.webmanifest", "/icon-192.png", "/icon-512.png", "/logo-pbd.png"];

async function simpanShell() {
  const c = await caches.open(VERSI);
  await c.addAll(SHELL).catch(() => undefined);
  // Ambil juga file JS/CSS yang dirujuk index.html terbaru
  try {
    const res = await fetch("/index.html", { cache: "no-store" });
    if (res.ok) {
      const html = await res.clone().text();
      await c.put("/index.html", res);
      const aset = [...html.matchAll(/(?:src|href)="(\/assets\/[^"]+)"/g)].map((m) => m[1]);
      await Promise.all(aset.map((a) => c.add(a).catch(() => undefined)));
    }
  } catch (_) {
    /* offline saat install: abaikan */
  }
}

self.addEventListener("install", (e) => {
  e.waitUntil(simpanShell().then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== VERSI).map((k) => caches.delete(k))))
      .then(() => simpanShell())
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (url.pathname.startsWith("/api/")) return;

  if (req.mode === "navigate") {
    e.respondWith(
      fetch(req)
        .then((res) => {
          if (res.ok) {
            const copy = res.clone();
            caches.open(VERSI).then((c) => c.put("/index.html", copy));
          }
          return res;
        })
        .catch(async () => (await caches.match("/index.html")) || (await caches.match("/")) || Response.error()),
    );
    return;
  }

  if (url.pathname.startsWith("/assets/") || SHELL.includes(url.pathname)) {
    e.respondWith(
      caches.match(req).then(
        (hit) =>
          hit ||
          fetch(req).then((res) => {
            if (res.ok) {
              const copy = res.clone();
              caches.open(VERSI).then((c) => c.put(req, copy));
            }
            return res;
          }),
      ),
    );
  }
});
