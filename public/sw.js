const CACHE = "viniflow-shell-v12";
const SHARE_CACHE = "viniflow-shares";
const SHELL = [
  "./",
  "./index.html",
  "./styles.css",
  "./manifest.webmanifest",
  "./js/app.js",
  "./js/backup.js",
  "./js/catalog.js",
  "./js/db.js",
  "./js/europe.js",
  "./js/geo.js",
  "./js/label.js",
  "./js/map.js",
  "./js/mistral.js",
  "./js/scanner.js",
  "./js/share.js",
  "./js/wine.js",
  "./data/wines.json",
  "./icons/icon.svg",
  "./icons/icon-192.png",
  "./icons/icon-512.png"
];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((cache) => cache.addAll(SHELL)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys().then((keys) => Promise.all(
      keys.filter((key) => key.startsWith("viniflow-") && key !== CACHE && key !== SHARE_CACHE).map((key) => caches.delete(key))
    ))
  );
  self.clients.claim();
});

async function receiveSharedText(request) {
  const scope = self.registration.scope;
  try {
    const formData = await request.formData();
    const value = ["text", "title", "url"]
      .map((name) => formData.get(name))
      .find((item) => typeof item === "string" && item.trim());
    const text = typeof value === "string" ? value.replace(/\r\n?/g, "\n").trim().slice(0, 4000) : "";
    if (!text) return Response.redirect(new URL("./#scanner", scope).href, 303);
    const id = crypto.randomUUID();
    const cache = await caches.open(SHARE_CACHE);
    await cache.put(new URL(`./share/${id}`, scope).href, new Response(text, {
      headers: { "Content-Type": "text/plain;charset=utf-8" }
    }));
    return Response.redirect(new URL(`./?share=${id}#nouveau`, scope).href, 303);
  } catch {
    return Response.redirect(new URL("./#scanner", scope).href, 303);
  }
}

self.addEventListener("fetch", (event) => {
  const url = new URL(event.request.url);
  const sharePath = new URL("./share-target", self.registration.scope).pathname;
  if (event.request.method === "POST" && url.origin === self.location.origin && url.pathname === sharePath) {
    event.respondWith(receiveSharedText(event.request));
    return;
  }
  if (event.request.method !== "GET" || url.origin !== self.location.origin || url.pathname.startsWith("/api/")) return;
  if (event.request.mode === "navigate") {
    event.respondWith(
      fetch(event.request)
        .then((response) => caches.open(CACHE).then((cache) => cache.put("./index.html", response.clone())).then(() => response))
        .catch(() => caches.match("./index.html"))
    );
    return;
  }
  event.respondWith(
    caches.match(event.request).then((cached) => cached || fetch(event.request).then((response) => {
      if (!response.ok) return response;
      return caches.open(CACHE).then((cache) => cache.put(event.request, response.clone())).then(() => response);
    }))
  );
});
