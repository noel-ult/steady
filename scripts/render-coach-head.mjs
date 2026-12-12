// Reproduce the offline poster and fallback stills. Uses the runtime mesh,
// shader and camera, so an unavailable GPU only changes angular resolution.
import { createHash } from 'node:crypto'
import { readFile, writeFile } from 'node:fs/promises'
import { chromium } from '@playwright/test'
import ts from 'typescript'

const dir = new URL('../public/coach/', import.meta.url)
const asset = await readFile(new URL('head.glb', dir))
if (createHash('sha256').update(asset).digest('hex') !== '717e571d91c95506f880901e356960cb526a140a6b63cb267bb3d7c359e64f2c') {
  throw Error('The model differs from the pinned CC0 asset. Check its license and layout.')
}
const module = await readFile(new URL('../src/vision/coachHead.ts', import.meta.url), 'utf8')
const source = ts.transpileModule(module, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext },
}).outputText
const browser = await chromium.launch({ channel: 'chromium', args: ['--enable-unsafe-swiftshader'] })
try {
  const page = await browser.newPage()
  await page.route('**/*', route => {
    switch (route.request().url()) {
      case 'http://localhost/':
        return route.fulfill({ body: '<title>Coach portrait</title>', contentType: 'text/html' })
      case 'http://localhost/renderer.js':
        return route.fulfill({ body: source, contentType: 'text/javascript' })
      case 'http://localhost/head.glb':
        return route.fulfill({ body: asset, contentType: 'model/gltf-binary' })
      default:
        return route.abort()
    }
  })
  await page.goto('http://localhost/')
  const rendered = await page.evaluate(async () => {
    const { createBust, stillPoses, sheetSize } = await import('/renderer.js')
    const canvas = (width, height) => Object.assign(document.createElement('canvas'), { width, height })
    const gl = canvas(800, 640).getContext('webgl2', { alpha: false, antialias: true })
    if (!gl) throw Error('WebGL2 unavailable')
    const draw = await createBust(gl, await (await fetch('/head.glb')).arrayBuffer())
    const frame = canvas(600, 480)
    const sheet = canvas(sheetSize * 360, sheetSize * 288)
    const ctx = sheet.getContext('2d')
    const results = {}
    for (const name of ['poses', 'example']) {
      for (const [index, pose] of stillPoses.entries()) {
        draw(pose, name === 'example')
        frame.getContext('2d').drawImage(gl.canvas, 0, 0, frame.width, frame.height)
        if (!index) results.centre = frame.toDataURL('image/webp', .92)
        ctx.drawImage(frame, index % sheetSize * 360, Math.floor(index / sheetSize) * 288, 360, 288)
      }
      results[name] = sheet.toDataURL('image/webp', .87)
    }
    return results
  })
  for (const [name, url] of Object.entries(rendered)) {
    if (!url.startsWith('data:image/webp;')) throw Error('Expected a WebP image')
    await writeFile(new URL(name + '.webp', dir), Buffer.from(url.split(',')[1], 'base64'))
  }
} finally {
  await browser.close()
}
