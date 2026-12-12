export const PRACTICE_MS = 120_000
export const BLOCK_MS = 30_000
export const FOCUS_MS = 20_000
export const SETTLE_AFTER_MS = 15_000
export const STANDING_MS = 30_000
// Leave room for the entire spoken prompt. These are interface timings only.
export const FOLLOW_UP_MS = 14_000
export const FOLLOW_UP_PRIVACY_MS = 30_000

export function remainingSeconds(total: number, elapsed: number) {
  return Math.max(0, Math.ceil((total - elapsed) / 1000))
}

export function clockText(seconds: number) {
  const two = (n: number) => String(n).padStart(2, '0')
  return two(Math.floor(seconds / 60)) + ':' + two(Math.floor(seconds % 60))
}
