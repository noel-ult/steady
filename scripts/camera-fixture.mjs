// Optional local Chromium smoke test. Requires Node.js, FFmpeg and internet access.
// Run node scripts/camera-fixture.mjs /tmp/steady-camera/face.y4m
// Google’s Face Landmarker example uses this public portrait for inference.
// https://github.com/google-ai-edge/mediapipe-samples/blob/main/examples/face_landmarker/python/face_landmarker.py
// Photo credited there to https://unsplash.com/photos/mt2fyrdXxzk (https://unsplash.com/license).
import { execFileSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { mkdirSync } from 'node:fs'
import { dirname, resolve } from 'node:path'

if (process.argv.length !== 3 || !process.argv[2].endsWith('.y4m')) {
  console.error('Usage: node scripts/camera-fixture.mjs /tmp/steady-camera/face.y4m')
  process.exit(1)
}
const output = resolve(process.argv[2])
const source = 'https://storage.googleapis.com/mediapipe-assets/business-person.png'
const response = await fetch(source, { signal: AbortSignal.timeout(30_000) })
if (!response.ok) throw new Error(`Sample download failed (HTTP ${response.status})`)
const input = Buffer.from(await response.arrayBuffer())
const expected = '1f61cf0603cef77ffca4e24848ddf8290b5651d03b957e93b742c9ef963b5c11'
if (createHash('sha256').update(input).digest('hex') !== expected) {
  throw new Error('The sample portrait has changed. Verify its source before updating the checksum.')
}

// Preserve the full portrait with side padding. Chromium repeats this one-second file.
mkdirSync(dirname(output), { recursive: true })
execFileSync('ffmpeg', [
  '-v', 'error', '-f', 'image2pipe', '-framerate', '15', '-c:v', 'png', '-i', 'pipe:0',
  '-vf', 'scale=-2:480,setsar=1,pad=640:480:(ow-iw)/2:(oh-ih)/2,format=yuv420p,loop=loop=14:size=1:start=0',
  '-f', 'yuv4mpegpipe', '-y', output,
], { input })
console.log(`--use-file-for-fake-video-capture=${output}`)
