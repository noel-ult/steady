export type Locale = 'en-IN' | 'ml-IN'
export type Cue =
  | 'home' | 'prepare' | 'focus' | 'rest' | 'slower' | 'feet' | 'settle'
  | 'steady' | 'rise' | 'complete' | 'unwell' | 'urgent' | 'send'

export function createAudio(onSpeaking: (active: boolean) => void, onError: () => void) {
  const decoded = new Map<string, AudioBuffer>()
  let context: AudioContext | undefined
  let queue: AbortController | undefined
  let source: AudioBufferSourceNode | undefined
  let timeout: ReturnType<typeof setTimeout> | undefined
  let revision = 0
  let disposed = false

  async function ready() {
    if (!context || context.state === 'closed') context = new AudioContext()
    const output = context
    // Call resume inside the original click, before awaiting anything.
    if (output.state !== 'running') await output.resume()
    return output
  }

  function unlock() {
    if (disposed || globalThis.document?.hidden) return
    const attempt = ++revision
    void ready().catch(() => {
      if (attempt === revision && !queue) onError()
    })
  }

  async function load(output: AudioContext, url: string, signal: AbortSignal) {
    const cached = decoded.get(url)
    if (cached) return cached
    // A full-file GET works with the same response stored by the PWA precache.
    const response = await fetch(url, { mode: 'same-origin', signal })
    if (!response.ok || response.status === 206) throw new Error('Incomplete audio')
    const bytes = await response.arrayBuffer()
    signal.throwIfAborted()
    const buffer = await output.decodeAudioData(bytes)
    if (!signal.aborted) decoded.set(url, buffer)
    return buffer
  }

  function cancel() {
    ++revision
    clearTimeout(timeout)
    queue?.abort()
    queue = undefined
    if (source) {
      source.onended = null
      source.stop()
      source.disconnect()
      source = undefined
    }
  }

  function stop() {
    const speaking = Boolean(queue)
    cancel()
    if (speaking) onSpeaking(false)
  }

  function play(locale: Locale, ...cues: Cue[]) {
    if (disposed || globalThis.document?.hidden || !cues.length) return stop()
    const replacing = Boolean(queue)
    cancel()
    queue = new AbortController()
    const { signal } = queue
    // Keep recognition suspended across every clip, including replacements.
    if (!replacing) onSpeaking(true)

    function fail() {
      if (signal.aborted) return
      stop()
      onError()
    }

    async function next() {
      if (signal.aborted) return
      const cue = cues.shift()
      if (!cue) return stop()
      // Autoplay blocking or a device interruption can leave resume or ended pending.
      clearTimeout(timeout)
      timeout = setTimeout(fail, 10_000)
      const output = await ready()
      if (signal.aborted) return
      const url = `${import.meta.env.BASE_URL}audio/${locale}/${cue}.mp3`
      const buffer = await load(output, url, signal)
      if (signal.aborted) return
      if (globalThis.document?.hidden) return stop()
      const node = output.createBufferSource()
      node.buffer = buffer
      node.connect(output.destination)
      node.onended = () => {
        if (source !== node || signal.aborted) return
        node.disconnect()
        source = undefined
        void next().catch(fail)
      }
      try {
        node.start()
      } catch (error) {
        node.disconnect()
        throw error
      }
      source = node
      clearTimeout(timeout)
      timeout = setTimeout(fail, buffer.duration * 1000 + 3000)
    }

    void next().catch(fail)
  }

  function onVisibility() {
    if (document.hidden) stop()
  }
  globalThis.document?.addEventListener('visibilitychange', onVisibility)
  globalThis.window?.addEventListener('pagehide', stop)

  function dispose() {
    if (disposed) return
    disposed = true
    globalThis.document?.removeEventListener('visibilitychange', onVisibility)
    globalThis.window?.removeEventListener('pagehide', stop)
    stop()
    decoded.clear()
    if (context && context.state !== 'closed') void context.close().catch(() => {})
    context = undefined
  }

  return { unlock, play, stop, dispose }
}
