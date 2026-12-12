export type Mode = 'home' | 'practice' | 'standing' | 'unwell'
export type Intention = 'water' | 'medicine' | 'restroom'
export type TrackingStatus = 'off' | 'loading' | 'live' | 'lost' | 'timed'
export type Phase = 'home' | 'prepare' | 'focus' | 'rest' | 'done' | 'choose' | 'buffer' | 'settle' | 'check' | 'rise' | 'unwell'

export interface SessionSummary {
  mode: 'practice' | 'standing'
  activeSeconds: number
  slowerCueCount: number
  trackedSeconds: number
  outcome: 'completed' | 'stopped' | 'unwell'
}
