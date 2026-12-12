import { preloadVision, saveVisionLoader } from './vision/assets'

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

async function prepareCamera(binaries = preloadVision()) {
  update('ready', 'loading')
  const saved = await binaries && await saveVisionLoader()
  update('ready', saved ? 'ready' : 'failed')
}

export async function prepareOffline() {
  try {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) {
      update('failed', 'failed')
      return
    }
    const binaries = preloadVision()
    const registration = await navigator.serviceWorker.register(root + 'sw.js', { scope: root })
    registration.installing?.addEventListener('statechange', event => {
      if (!registration.active && (event.target as ServiceWorker).state === 'redundant') {
        update('failed', 'failed')
      }
    })
    await navigator.serviceWorker.ready
    window.addEventListener('online', () => {
      if (status.camera === 'failed') void prepareCamera()
    })
    await prepareCamera(binaries)
  } catch {
    update('failed', 'failed')
  }
}
