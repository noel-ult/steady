/// <reference lib="webworker" />
import { clientsClaim } from 'workbox-core'
import { CacheableResponsePlugin } from 'workbox-cacheable-response'
import { cleanupOutdatedCaches, PrecacheController, PrecacheRoute } from 'workbox-precaching'
import { NavigationRoute, registerRoute } from 'workbox-routing'
import { CacheFirst } from 'workbox-strategies'

declare const self: ServiceWorkerGlobalScope

const entries = self.__WB_MANIFEST
const precache = new PrecacheController()
precache.addToCacheList(entries)

// Workbox installs one URL at a time per controller. Share its default cache
// across six installers so short prompts can download together. Each install
// calls waitUntil, so the browser requires every group to finish successfully.
const installers = Array.from({ length: 6 }, () => new PrecacheController())
const seen = new Set<string>()
for (const entry of entries) {
  const url = new URL(typeof entry === 'string' ? entry : entry.url, self.location.href).href
  if (seen.has(url)) continue
  installers[seen.size % installers.length].addToCacheList([entry])
  seen.add(url)
}
for (const installer of installers) self.addEventListener('install', installer.install)

// Only the complete list can remove stale revisions. Leave updates waiting
// while existing clients are using a previous version of the guide.
self.addEventListener('activate', precache.activate)
cleanupOutdatedCaches()
clientsClaim()
registerRoute(new PrecacheRoute(precache))
registerRoute(new NavigationRoute(precache.createHandlerBoundToURL('index.html'), {
  denylist: [/\/vision\//, /\/healthz/],
}))

// The optional camera cache may already be warming during installation.
registerRoute(({ url, sameOrigin }) => sameOrigin &&
  /\/vision\/v1\/(?:face_landmarker\.task|wasm\/vision_wasm_module_internal\.(?:js|wasm))$/.test(url.pathname),
  new CacheFirst({
    cacheName: 'steady-vision-v1',
    plugins: [new CacheableResponsePlugin({ statuses: [200] })],
    // Prefetch and module imports can differ on Origin for a Vary: Origin host.
    matchOptions: { ignoreVary: true },
  }),
)
