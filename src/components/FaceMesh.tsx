import { useLayoutEffect, useRef } from 'react'
import type { MeshFrame } from '../vision/camera'

// A few landmarks along the face oval, eyes, nose and mouth.
const accents = [10, 109, 338, 54, 284, 234, 454, 172, 397, 152, 33, 263, 468, 473, 1, 61, 291]

function drawMesh(ctx: CanvasRenderingContext2D, frame: MeshFrame) {
  const { width, height } = ctx.canvas
  ctx.fillStyle = '#0b273f'
  ctx.fillRect(0, 0, width, height)
  const { points, aspect, lines, outline } = frame
  if (points.length !== 478 * 2 || !Number.isFinite(aspect) || aspect <= 0) return

  let left = Infinity, right = -Infinity, top = Infinity, bottom = -Infinity
  for (let i = 0; i < points.length; i += 2) {
    left = Math.min(left, points[i])
    right = Math.max(right, points[i])
    top = Math.min(top, points[i + 1])
    bottom = Math.max(bottom, points[i + 1])
  }
  // Restore the source proportions before fitting and mirroring the face.
  const scale = 0.86 * Math.min(width / ((right - left) * aspect), height / (bottom - top))
  if (right <= left || bottom <= top || !Number.isFinite(scale) || scale <= 0) return
  const xy = new Float32Array(points.length)
  for (let i = 0; i < points.length; i += 2) {
    xy[i] = width / 2 - (points[i] - (left + right) / 2) * aspect * scale
    xy[i + 1] = height / 2 + (points[i + 1] - (top + bottom) / 2) * scale
  }

  function stroke(edges: Uint16Array, color: string, thickness: number) {
    ctx.beginPath()
    for (let i = 0; i + 1 < edges.length; i += 2) {
      const a = edges[i] * 2, b = edges[i + 1] * 2
      if (a >= xy.length || b >= xy.length) continue
      ctx.moveTo(xy[a], xy[a + 1])
      ctx.lineTo(xy[b], xy[b + 1])
    }
    ctx.strokeStyle = color
    ctx.lineWidth = thickness
    ctx.stroke()
  }
  stroke(lines, 'rgba(71, 222, 213, 0.28)', 1)
  stroke(outline, '#2ce5d5', 2.5)

  ctx.beginPath()
  for (const index of accents) {
    const x = xy[index * 2], y = xy[index * 2 + 1]
    ctx.moveTo(x + 3.5, y)
    ctx.arc(x, y, 3.5, 0, Math.PI * 2)
  }
  ctx.fillStyle = '#d8fffa'
  ctx.fill()
}

export function FaceMesh({ frame, label }: { frame: MeshFrame, label: string }) {
  const canvas = useRef<HTMLCanvasElement>(null)
  useLayoutEffect(() => {
    try {
      const ctx = canvas.current?.getContext('2d')
      if (ctx) drawMesh(ctx, frame)
    } catch {
      // Privacy settings can disable canvas. Keep the numeric readings available.
    }
  }, [frame])
  return <canvas ref={canvas} className="face-mesh" width={800} height={340} role="img" aria-label={label} />
}
