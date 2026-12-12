// Keep fonts, legal notices and the module worker runtime in sync with package-lock.
import { copyFile, mkdir, readFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
import { dirname } from 'node:path'

const sources = {
  'fonts/noto-sans.woff2': '@fontsource-variable/noto-sans/files/noto-sans-latin-wght-normal.woff2',
  'fonts/noto-sans-malayalam.woff2': '@fontsource-variable/noto-sans-malayalam/files/noto-sans-malayalam-malayalam-wght-normal.woff2',
  'notices/noto-sans.txt': '@fontsource-variable/noto-sans/LICENSE',
  'notices/noto-sans-malayalam.txt': '@fontsource-variable/noto-sans-malayalam/LICENSE',
  'notices/mediapipe.txt': '@mediapipe/tasks-vision/NOTICE',
  'notices/mediapipe-license.txt': '@mediapipe/tasks-vision/LICENSE',
}
for (const extension of ['js', 'wasm']) {
  const name = 'vision_wasm_module_internal.' + extension
  sources['vision/v1/wasm/' + name] = '@mediapipe/tasks-vision/wasm/' + name
}

await Promise.all(Object.entries(sources).map(async ([dest, file]) => {
  const target = 'public/' + dest
  await mkdir(dirname(target), {recursive: true})
  await copyFile('node_modules/' + file, target)
}))

const model = await readFile('public/vision/v1/face_landmarker.task')
const hash = createHash('sha256').update(model).digest('hex')
if (hash !== '64184e229b263107bc2b804c6625db1341ff2bb731874b0bcc2fe6544e0bc9ff')
  throw new Error('Unexpected Face Landmarker model. Check the source and cache version.')
