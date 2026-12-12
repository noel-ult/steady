const formats = [
  ['webm', 'video/webm; codecs="vp8"'],
  ['mp4', 'video/mp4; codecs="avc1.42E01E"'],
] as const

// The clips are small. Reading the complete cached response avoids media range
// requests when the venue has no connection, including on mobile Safari.
export async function playDemoVideo(video: HTMLVideoElement, signal: AbortSignal) {
  video.loop = true
  for (const [extension, mime] of formats) {
    if (!video.canPlayType(mime)) continue
    try {
      const response = await fetch(`${import.meta.env.BASE_URL}demo/attention.${extension}`, {
        mode: 'same-origin', redirect: 'error', signal,
      })
      if (signal.aborted) return
      if (response.status !== 200) continue
      const data = await response.blob()
      if (signal.aborted) return
      const url = URL.createObjectURL(data)
      function release() {
        video.removeAttribute('src')
        video.load()
        URL.revokeObjectURL(url)
      }
      signal.addEventListener('abort', release, { once: true })
      try {
        video.src = url
        await video.play()
        return
      } catch {
        if (signal.aborted) return
        signal.removeEventListener('abort', release)
        release()
      }
    } catch {
      if (signal.aborted) return
    }
  }
  throw new Error('No playable demo clip')
}
