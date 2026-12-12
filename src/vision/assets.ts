export const VISION_CACHE = 'steady-vision-v1'

export function visionAssets() {
  const directory = new URL(`${import.meta.env.BASE_URL}vision/v1/`, self.location.origin)
  if (directory.origin !== self.location.origin) throw new Error('Non-local model path')
  const wasmPath = new URL('wasm', directory).href
  return {
    model: new URL('face_landmarker.task', directory).href,
    wasmPath,
    binary: `${wasmPath}/vision_wasm_module_internal.wasm`,
    loader: `${wasmPath}/vision_wasm_module_internal.js`,
  }
}

async function saveFiles(files: ('model' | 'binary' | 'loader')[]) {
  const controller = new AbortController()
  const deadline = setTimeout(() => controller.abort(), 90_000)
  try {
    const assets = visionAssets()
    const cache = await caches.open(VISION_CACHE)
    // Keep successful downloads if a sibling fails. Joining all requests avoids
    // starting a second WASM transfer while the first is still in progress.
    const results = await Promise.allSettled(files.map(async key => {
      const url = assets[key]
      if (await cache.match(url, { ignoreVary: true })) return
      const response = await fetch(url, {
        mode: 'same-origin', redirect: 'error', signal: controller.signal,
        cache: key === 'loader' ? 'force-cache' : 'default',
      })
      if (response.status !== 200) throw new Error('Incomplete camera file')
      await cache.put(url, response)
    }))
    return results.every(result => result.status === 'fulfilled')
  } catch {
    // Storage can be unavailable even when the camera works online.
    return false
  } finally {
    clearTimeout(deadline)
  }
}

let downloading = false
let latest = Promise.resolve(false)

// The page can start these large downloads before the service worker takes
// control. They contain no camera data and require no media permissions.
export function preloadVision() {
  if (!downloading) {
    downloading = true
    latest = saveFiles(['model', 'binary']).finally(() => { downloading = false })
  }
  return latest
}

// Remember an unsuccessful attempt so the worker can use the cold network
// deadline even when storage was already refused before camera opt-in.
export function latestVisionDownload() {
  return latest
}

// MediaPipe imports this module as script. Once the core is active, use
// the browser's copy if it already ran on the first, uncontrolled page.
export function saveVisionLoader() {
  return saveFiles(['loader'])
}
