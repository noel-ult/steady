// Run in the Steady project after npm ci and npx playwright install chromium.
// Requires FFmpeg with libx264 and libvpx. This script never opens a camera.
// Source https://mint.gg/free-3d-models/south-asian-man-head (CC0 1.0).
// Usage: node scripts/render-demo.mjs public/demo [path/to/head.glb]
import { createHash } from 'node:crypto'
import { chromium } from '@playwright/test'
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, readFile } from 'node:fs/promises'
import { join } from 'node:path'

const out = process.argv[2]
if (!out) throw new Error('Specify a directory for the demo clips')
const source = 'https://mint.gg/free-3d-models/download/south-asian-man-head'
async function download() {
  const res = await fetch(source, { signal: AbortSignal.timeout(60_000) })
  if (!res.ok) throw new Error('Model download failed with HTTP ' + res.status)
  return Buffer.from(await res.arrayBuffer())
}
const data = process.argv[3] ? await readFile(process.argv[3]) : await download()
const expected = '717e571d91c95506f880901e356960cb526a140a6b63cb267bb3d7c359e64f2c'
if (createHash('sha256').update(data).digest('hex') !== expected) {
  throw new Error('The model differs from the checked version. Recheck its license and geometry.')
}
const fps = 15
// Time (s), yaw (deg), pitch (deg). The last frame and the first frame align.
const keys = [
  [0, 0, 0], [0.9, 0.35, -0.2], [2.05, -0.43, 0.31], [3.05, 0.22, -0.19], [4, 0, 0],
  [4.65, 2, -0.8], [5.45, -2, 0.85], [6, 0, 0],
  [6.33, 14, -5.8], [6.77, -14, 6.4], [7.21, 14, -4.8], [7.64, -12, 3.5], [8, 0, 0],
  [9, 0.4, 0.28], [10.1, -0.39, -0.14], [11, 0, 0], [12.4, 0.29, 0.2],
  [14, -0.45, -0.33], [15.93, 0, 0], [16, 0, 0],
]

function pose(time) {
  const i = keys.findIndex(([s]) => s > time)
  const a = keys[i - 1], b = keys[i]
  const f = (time - a[0]) / (b[0] - a[0])
  const w = f * f * (3 - 2 * f)
  return [1, 2].map(j => a[j] + w * (b[j] - a[j]))
}

// Only the pinned mesh layout is supported. A general-purpose GLTF loader isn't needed.
async function setup() {
  const buffer = await (await fetch('/head.glb')).arrayBuffer()
  const length = new DataView(buffer).getUint32(12, true)
  const model = JSON.parse(new TextDecoder().decode(new Uint8Array(buffer, 20, length)))
  function bytes(i) {
    const view = model.bufferViews[i]
    return new Uint8Array(buffer, 28 + length + view.byteOffset, view.byteLength)
  }
  const texture = await createImageBitmap(new Blob([bytes(4)], { type: 'image/jpeg' }))
  const canvas = document.querySelector('canvas')
  const gl = canvas.getContext('webgl2', { alpha: false, antialias: true, preserveDrawingBuffer: true })
  if (!gl) throw new Error('WebGL2 unavailable')

  const vertex = `#version 300 es
    in vec3 position;
    in vec3 normal;
    in vec2 texcoord;
    out vec2 uv;
    out vec3 surface;
    out vec3 coords;
    uniform float yaw;
    uniform float pitch;
    void main() {
      float c = cos(yaw), s = sin(yaw), p = cos(pitch), q = sin(pitch);
      mat3 Y = mat3(c,0.,-s, 0.,1.,0., s,0.,c);
      mat3 X = mat3(1.,0.,0., 0.,p,q, 0.,-q,p);
      vec3 pivot = vec3(0.,-.4,-.04);
      // Keep the base of the neck still and rotate above it.
      float weight = smoothstep(-.78,-.38,position.y);
      vec3 v = mix(position,Y*X*(position-pivot)+pivot,weight);
      gl_Position = vec4(v.x*.81,v.y*.978,-v.z*.75,1.);
      surface = mix(normal,Y*X*normal,weight);
      uv = texcoord;
      coords = position;
    }`
  const fragment = `#version 300 es
    precision highp float;
    in vec2 uv;
    in vec3 surface;
    in vec3 coords;
    out vec4 color;
    uniform sampler2D tex;
    void main() {
      vec3 n = normalize(surface);
      float diffuse = max(dot(normalize(vec3(-.6,.9,1.4)),n),0.);
      vec3 albedo = texture(tex,uv).rgb;
      // Soften the white seam at the temples without tinting the eyes.
      float rim = smoothstep(.28,.42,abs(coords.x))*step(-.5,coords.y);
      float edge = smoothstep(.8,.93,min(albedo.r,min(albedo.g,albedo.b)));
      albedo = mix(albedo,vec3(.88,.67,.58),rim*edge);
      color = vec4(albedo*(.81+.33*diffuse),1.);
    }`
  const program = gl.createProgram()
  for (const [type, text] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type)
    gl.shaderSource(shader, text)
    gl.compileShader(shader)
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(shader))
    gl.attachShader(program, shader)
  }
  gl.linkProgram(program)
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(program))
  gl.useProgram(program)
  for (const [i, name] of ['position', 'normal', 'texcoord'].entries()) {
    const attr = gl.getAttribLocation(program, name)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(gl.ARRAY_BUFFER, bytes(i), gl.STATIC_DRAW)
    gl.enableVertexAttribArray(attr)
    gl.vertexAttribPointer(attr, i === 2 ? 2 : 3, gl.FLOAT, false, 0, 0)
  }
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, gl.createBuffer())
  gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, bytes(3), gl.STATIC_DRAW)
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture())
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, texture)
  gl.generateMipmap(gl.TEXTURE_2D)
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR_MIPMAP_LINEAR)
  gl.enable(gl.DEPTH_TEST)
  gl.clearColor(.825, .916, .9, 1)
  const y = gl.getUniformLocation(program, 'yaw'), p = gl.getUniformLocation(program, 'pitch')
  const frame = document.createElement('canvas')
  frame.width = canvas.width
  frame.height = canvas.height
  const ctx = frame.getContext('2d')
  ctx.scale(2, 2)
  const shirt = ctx.createLinearGradient(0, 280, 380, 330)
  shirt.addColorStop(0, '#146568')
  shirt.addColorStop(.47, '#0d6066')
  shirt.addColorStop(1, '#08474c')
  function shoulders(offset, fill) {
    ctx.beginPath()
    ctx.moveTo(0, 320)
    ctx.lineTo(0, 313)
    ctx.bezierCurveTo(34, 295, 100, 293, 135, 259)
    ctx.bezierCurveTo(142, 284+offset, 258, 284+offset, 265, 259)
    ctx.bezierCurveTo(300, 293, 366, 295, 400, 313)
    ctx.lineTo(400, 320)
    ctx.closePath()
    ctx.fillStyle = fill
    ctx.fill()
  }
  window.renderFrame = ([yaw, pitch]) => {
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT)
    gl.uniform1f(y, yaw * Math.PI / 180)
    gl.uniform1f(p, pitch * Math.PI / 180)
    gl.drawElements(gl.TRIANGLES, model.accessors[3].count, gl.UNSIGNED_INT, 0)
    ctx.drawImage(canvas, 0, 0, 400, 320)
    shoulders(1, '#11484b')
    shoulders(8, shirt)
    return frame.toDataURL('image/png').split(',')[1]
  }
}

await mkdir(out, { recursive: true })
const browser = await chromium.launch({channel:'chromium', args:['--enable-unsafe-swiftshader']})
let encoder
try {
  const page = await browser.newPage()
  await page.route('**/*', route => {
    const url = new URL(route.request().url())
    if (url.origin !== 'http://localhost') return route.abort()
    if (url.pathname === '/') return route.fulfill({body:'<canvas width="800" height="640"></canvas>', contentType:'text/html'})
    if (url.pathname === '/head.glb') return route.fulfill({body:data, contentType:'model/gltf-binary'})
    return route.abort()
  })
  await page.goto('http://localhost/')
  await page.evaluate(setup)
  const common = ['-an', '-vf', 'scale=400:320:flags=lanczos', '-pix_fmt', 'yuv420p', '-g', '60', '-threads', '2']
  encoder = spawn('ffmpeg', [
    '-v', 'error', '-y', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'png', '-i', 'pipe:0',
    ...common, '-c:v', 'libx264', '-crf', '20', '-profile:v', 'baseline', '-level', '3.0', '-preset', 'slow',
    '-movflags', '+faststart', join(out,'attention.mp4'),
    ...common, '-c:v', 'libvpx', '-b:v', '220k', '-crf', '12', '-deadline', 'good', '-cpu-used', '1',
    join(out,'attention.webm'),
  ], { stdio: ['pipe', 'ignore', 'inherit'] })
  const done = once(encoder, 'exit')
  for (let frame = 0; frame < 16 * fps; frame++) {
    const png = await page.evaluate(p => window.renderFrame(p), pose(frame / fps))
    if (!encoder.stdin.write(Buffer.from(png, 'base64'))) await once(encoder.stdin, 'drain')
  }
  encoder.stdin.end()
  if ((await done)[0] !== 0) throw new Error('FFmpeg encoding failed')
} finally {
  await browser.close()
  if (encoder && encoder.exitCode === null) encoder.kill()
}
