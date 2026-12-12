export type CacheState = 'loading' | 'ready' | 'failed'
export interface OfflineStatus { core: CacheState, camera: CacheState }

let status: OfflineStatus = { core: 'loading', camera: 'loading' }
const listeners = new Set<() => void>()

export function subscribeOffline(notify: () => void) {
  listeners.add(notify)
  return () => { listeners.delete(notify) }
}
export function getOfflineStatus(): OfflineStatus {
  return status
}
function update(core: CacheState, camera: CacheState) {
  status = { core, camera }
  listeners.forEach(notify => notify())
}

const root = import.meta.env.BASE_URL

async function prepareCamera() {
  const assets = [
    'face_landmarker.task',
    'wasm/vision_wasm_module_internal.js',
    'wasm/vision_wasm_module_internal.wasm',
  ].map(path => root + 'vision/v1/' + path)
  try {
    const cache = await caches.open('steady-vision-v1')
    // Use the same cache as the Workbox route. A failed download never fails SW installation.
    const missing: string[] = []
    for (const url of assets) {
      if (!(await cache.match(url, { ignoreVary: true }))) missing.push(url)
    }
    if (missing.length) await cache.addAll(missing)
    update('ready', 'ready')
  } catch {
    update('ready', 'failed')
  }
}

export async function prepareOffline() {
  try {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) {
      update('failed', 'failed')
      return
    }
    const registration = await navigator.serviceWorker.register(root + 'sw.js', { scope: root })
    registration.installing?.addEventListener('statechange', event => {
      if (!registration.active && (event.target as ServiceWorker).state === 'redundant') {
        update('failed', 'failed')
      }
    })
    await navigator.serviceWorker.ready
    update('ready', 'loading')
    window.addEventListener('online', () => {
      if (status.camera === 'failed') void prepareCamera()
    })
    await prepareCamera()
  } catch {
    update('failed', 'failed')
  }
}
