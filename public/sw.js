// Service worker for Order Asset Manager.
// Strategy: authenticated workspace HTML is never cached (network-first with a
// static offline fallback); hashed build assets are cached immutably; public
// images/fonts use stale-while-revalidate.
const VERSION = "v1"
const STATIC_CACHE = `oam-static-${VERSION}`
const ASSET_CACHE = `oam-assets-${VERSION}`
const OFFLINE_URL = "/offline.html"

const PRECACHE_URLS = [OFFLINE_URL, "/icon-192.png", "/icon-512.png"]

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(STATIC_CACHE)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .then(() => self.skipWaiting()),
  )
})

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(keys.filter((key) => key !== STATIC_CACHE && key !== ASSET_CACHE).map((key) => caches.delete(key))),
      )
      .then(() => self.clients.claim()),
  )
})

function isImmutableBuildAsset(url) {
  return url.pathname.startsWith("/_next/static/")
}

function isPublicAsset(url) {
  return /\.(png|jpg|jpeg|svg|webp|gif|ico|woff2?)$/.test(url.pathname)
}

async function cacheFirst(request) {
  const cached = await caches.match(request)
  if (cached) return cached
  const response = await fetch(request)
  if (response.ok) {
    const cache = await caches.open(ASSET_CACHE)
    cache.put(request, response.clone())
  }
  return response
}

async function staleWhileRevalidate(request) {
  const cache = await caches.open(ASSET_CACHE)
  const cached = await cache.match(request)
  const network = fetch(request)
    .then((response) => {
      if (response.ok) cache.put(request, response.clone())
      return response
    })
    .catch(() => undefined)
  return cached ?? (await network) ?? Response.error()
}

async function networkFirstNavigation(request) {
  try {
    return await fetch(request)
  } catch {
    const offline = await caches.match(OFFLINE_URL)
    return offline ?? Response.error()
  }
}

self.addEventListener("fetch", (event) => {
  const request = event.request
  if (request.method !== "GET") return

  const url = new URL(request.url)
  if (url.origin !== self.location.origin) return
  // Auth flows and API/data requests must always hit the network untouched.
  if (url.pathname.startsWith("/api/") || url.pathname.startsWith("/auth")) return

  if (request.mode === "navigate") {
    event.respondWith(networkFirstNavigation(request))
    return
  }

  if (isImmutableBuildAsset(url)) {
    event.respondWith(cacheFirst(request))
    return
  }

  if (isPublicAsset(url)) {
    event.respondWith(staleWhileRevalidate(request))
  }
})
