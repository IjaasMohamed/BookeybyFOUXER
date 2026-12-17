// Bump the version for every change to this worker or its immutable offline set.
const prefix = "bookey-static-";
const version = "v1";
const shell = prefix + version;
const assets = ["/offline.html", "/brand/icon-192.png", "/brand/icon-512.png",
  "/brand/icon-maskable-512.png", "/fonts/noto-Sinhala.woff", "/fonts/noto-Tamil.woff"];

self.addEventListener("install", event => {
  event.waitUntil((async () => {
    const cache = await caches.open(shell);
    // addAll commits atomically. An incomplete download cannot replace the active shell.
    try {
      await cache.addAll(assets.map(path => new Request(path, {
        credentials: "omit", cache: "no-store", redirect: "error"
      })));
    } catch (error) {
      if (!(await cache.keys()).length) await caches.delete(shell);
      throw error;
    }
  })());
});

self.addEventListener("message", event => {
  if (event.data === "apply" && event.source?.type === "window") event.waitUntil(self.skipWaiting());
});

self.addEventListener("activate", event => {
  event.waitUntil((async () => {
    for (const name of await caches.keys()) {
      if (name.startsWith(prefix) && name !== shell) await caches.delete(name);
    }
    await self.clients.claim();
  })());
});

self.addEventListener("fetch", event => {
  const request = event.request;
  if (request.method !== "GET" || request.headers.has("authorization") || request.headers.has("range")) return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (!url.search && request.url === url.origin + url.pathname && assets.includes(url.pathname)) {
    event.respondWith(caches.open(shell).then(async cache => await cache.match(request) || fetch(request)));
  } else if (request.mode === "navigate") {
    // Never look up or store the navigation URL. Only the constant offline document can substitute.
    event.respondWith(fetch(request,{cache:"no-store"}).catch(async () => {
      const page = await (await caches.open(shell)).match("/offline.html");
      if (!page) return Response.error();
      return new Response(page.body,{status:503, headers:{"Content-Type":"text/html; charset=utf-8",
        "Cache-Control":"no-store","Referrer-Policy":"no-referrer","X-Robots-Tag":"noindex"}});
    }));
  }
});
