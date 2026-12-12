export type Mode = 'home' | 'practice' | 'standing' | 'unwell'
// Keep the on-screen order and the private audio request group in sync.
export const intentions = ['water', 'medicine', 'restroom', 'walk'] as const
export type Intention = typeof intentions[number]
export type TrackingStatus = 'off' | 'loading' | 'live' | 'lost' | 'timed'
export type Phase = 'home' | 'prepare' | 'focus' | 'rest' | 'done' | 'choose' | 'buffer' | 'settle' | 'check' | 'rise' | 'unwell'

export interface SessionSummary {
  mode: 'practice' | 'standing'
  activeSeconds: number
  slowerCueCount: number
  trackedSeconds: number
  outcome: 'completed' | 'stopped' | 'unwell'
}
