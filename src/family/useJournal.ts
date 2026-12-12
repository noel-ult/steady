import { useCallback, useEffect, useState } from 'react'
import { readJournal, type Journal } from './journal'

// A tab may remain open for days. Prune on launch, local midnight and return
// from sleep, including when the family panel isn't mounted.
export function useJournal() {
  const [journal, setJournal] = useState<Journal>({ days: [], baseline: null })
  const refresh = useCallback(() => setJournal(readJournal()), [])

  useEffect(() => {
    let timer: number
    const sync = () => {
      window.clearTimeout(timer)
      refresh()
      const next = new Date()
      next.setHours(24, 0, 0, 0)
      timer = window.setTimeout(sync, Math.max(1, next.getTime() - Date.now()))
    }
    const visible = () => { if (!document.hidden) sync() }
    sync()
    window.addEventListener('storage', refresh)
    window.addEventListener('pageshow', sync)
    document.addEventListener('visibilitychange', visible)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('storage', refresh)
      window.removeEventListener('pageshow', sync)
      document.removeEventListener('visibilitychange', visible)
    }
  }, [refresh])

  return { journal, refresh }
}
