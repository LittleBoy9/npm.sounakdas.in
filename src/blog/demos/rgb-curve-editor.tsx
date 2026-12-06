import { useEffect, useMemo, useRef, useState } from 'react'
import { RGBCurve, applyLUT, generateLUT, getDefaultChannelPoints, type ChannelPoints, type RGBCurveStyles } from 'rgb-curve'
import './rgb-curve-editor.css'

/**
 * Live rgb-curve demo for the "Lightroom-style RGB curves editor" post: the real
 * <RGBCurve> in controlled mode, its LUT (generateLUT) applied with applyLUT to
 * every pixel of a procedurally drawn test image on a <canvas>. Presets and Reset
 * set the points, so they update both the curve and the image.
 */

const IMG_W = 480
const IMG_H = 300

type PresetName = 'contrast' | 'fade' | 'warm' | 'cool'

const presets: Record<PresetName, { label: string; points: () => ChannelPoints }> = {
  contrast: {
    label: 'Contrast',
    // The preset from the post.
    points: () => ({
      ...getDefaultChannelPoints(),
      master: [
        { x: 0, y: 0 },
        { x: 64, y: 48 },
        { x: 192, y: 208 },
        { x: 255, y: 255 },
      ],
    }),
  },
  fade: {
    label: 'Fade',
    points: () => ({
      ...getDefaultChannelPoints(),
      master: [
        { x: 0, y: 44 },
        { x: 128, y: 134 },
        { x: 255, y: 232 },
      ],
    }),
  },
  warm: {
    label: 'Warm',
    points: () => ({
      ...getDefaultChannelPoints(),
      red: [{ x: 0, y: 0 }, { x: 128, y: 152 }, { x: 255, y: 255 }],
      blue: [{ x: 0, y: 0 }, { x: 128, y: 106 }, { x: 255, y: 236 }],
    }),
  },
  cool: {
    label: 'Cool',
    points: () => ({
      ...getDefaultChannelPoints(),
      red: [{ x: 0, y: 0 }, { x: 128, y: 112 }, { x: 255, y: 240 }],
      blue: [{ x: 0, y: 18 }, { x: 128, y: 150 }, { x: 255, y: 255 }],
    }),
  },
}

// ─── Procedural test image ──────────────────────────────────

function drawTestImage(ctx: CanvasRenderingContext2D) {
  const horizon = 168
  const landBottom = 240

  // Sky
  const sky = ctx.createLinearGradient(0, 0, 0, horizon)
  sky.addColorStop(0, '#1e3a8a')
  sky.addColorStop(0.55, '#c2410c')
  sky.addColorStop(1, '#fde68a')
  ctx.fillStyle = sky
  ctx.fillRect(0, 0, IMG_W, horizon)

  // Sun
  const sun = ctx.createRadialGradient(330, 128, 4, 330, 128, 70)
  sun.addColorStop(0, 'rgba(255, 251, 235, 1)')
  sun.addColorStop(0.25, 'rgba(254, 240, 138, 0.95)')
  sun.addColorStop(1, 'rgba(254, 215, 170, 0)')
  ctx.fillStyle = sun
  ctx.fillRect(0, 0, IMG_W, horizon)

  // Mountain ridges, back to front
  const ridge = (base: number, amp: number, f1: number, f2: number, phase: number, fill: string | CanvasGradient) => {
    ctx.beginPath()
    ctx.moveTo(0, horizon)
    for (let x = 0; x <= IMG_W; x += 4) {
      const y = base - amp * (0.6 * Math.sin(x * f1 + phase) + 0.4 * Math.sin(x * f2 + phase * 2.3))
      ctx.lineTo(x, y)
    }
    ctx.lineTo(IMG_W, horizon)
    ctx.closePath()
    ctx.fillStyle = fill
    ctx.fill()
  }
  ridge(118, 26, 0.018, 0.047, 0.4, '#7c3aed')
  ridge(136, 22, 0.024, 0.061, 2.1, '#4338ca')
  const near = ctx.createLinearGradient(0, 120, 0, horizon)
  near.addColorStop(0, '#0f766e')
  near.addColorStop(1, '#134e4a')
  ridge(154, 16, 0.031, 0.083, 4.2, near)

  // Lake with a reflected sky
  const lake = ctx.createLinearGradient(0, horizon, 0, landBottom)
  lake.addColorStop(0, '#fcd34d')
  lake.addColorStop(0.3, '#b45309')
  lake.addColorStop(1, '#172554')
  ctx.fillStyle = lake
  ctx.fillRect(0, horizon, IMG_W, landBottom - horizon)
  ctx.fillStyle = 'rgba(255, 255, 255, 0.35)'
  for (let i = 0; i < 9; i++) ctx.fillRect(300 + ((i * 37) % 60), horizon + 6 + i * 7, 40 - i * 3, 2)

  // Foreground shore
  ctx.beginPath()
  ctx.moveTo(0, landBottom)
  ctx.lineTo(0, 200)
  ctx.quadraticCurveTo(90, 188, 190, 226)
  ctx.lineTo(220, landBottom)
  ctx.closePath()
  ctx.fillStyle = '#14532d'
  ctx.fill()

  // Colour swatches
  const swatches = ['#ef4444', '#f97316', '#eab308', '#22c55e', '#06b6d4', '#3b82f6', '#8b5cf6', '#ec4899']
  const sw = IMG_W / swatches.length
  swatches.forEach((c, i) => {
    ctx.fillStyle = c
    ctx.fillRect(Math.floor(i * sw), landBottom, Math.ceil(sw), 30)
  })

  // Grey ramp, 0 → 255
  const ramp = ctx.createLinearGradient(0, 0, IMG_W, 0)
  ramp.addColorStop(0, '#000')
  ramp.addColorStop(1, '#fff')
  ctx.fillStyle = ramp
  ctx.fillRect(0, landBottom + 30, IMG_W, IMG_H - landBottom - 30)
}

// Default dark theme, with compact tabs so they fit the narrower editor.
const curveStyles: RGBCurveStyles = {
  container: { padding: 12, gap: 10 },
  canvasWrapper: { alignSelf: 'center' },
  tabs: { gap: 2, tab: { padding: '6px 8px', fontSize: 12 } },
  histogram: { opacity: 0.35 },
}

// ─── Component ──────────────────────────────────────────────

export default function RgbCurveEditor() {
  const rootRef = useRef<HTMLDivElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const originalRef = useRef<ImageData | null>(null)

  const [points, setPoints] = useState<ChannelPoints>(getDefaultChannelPoints)
  const [preset, setPreset] = useState<PresetName | 'none' | 'custom'>('none')
  const [showOriginal, setShowOriginal] = useState(false)
  const [histogram, setHistogram] = useState<Uint32Array | undefined>(undefined)
  const [rootWidth, setRootWidth] = useState(0)
  const [ready, setReady] = useState(false)

  const lut = useMemo(() => generateLUT(points), [points])

  // Fixed-size editor: work out a size that fits the column.
  useEffect(() => {
    const el = rootRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => setRootWidth(el.clientWidth))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // Draw the test image once and keep its untouched pixels.
  useEffect(() => {
    const canvas = canvasRef.current
    const ctx = canvas?.getContext('2d', { willReadFrequently: true })
    if (!canvas || !ctx) return
    canvas.width = IMG_W
    canvas.height = IMG_H
    drawTestImage(ctx)
    originalRef.current = ctx.getImageData(0, 0, IMG_W, IMG_H)
    setReady(true)
  }, [])

  // Re-apply the curves to the original pixels whenever they change.
  useEffect(() => {
    const ctx = canvasRef.current?.getContext('2d')
    const original = originalRef.current
    if (!ctx || !original) return
    const out = new ImageData(new Uint8ClampedArray(original.data), original.width, original.height)
    const px = out.data
    const counts = new Uint32Array(256)
    for (let i = 0; i < px.length; i += 4) {
      if (!showOriginal) {
        const [r, g, b] = applyLUT(px[i], px[i + 1], px[i + 2], lut)
        px[i] = r
        px[i + 1] = g
        px[i + 2] = b
      }
      counts[Math.round(0.2126 * px[i] + 0.7152 * px[i + 1] + 0.0722 * px[i + 2])]++
    }
    ctx.putImageData(out, 0, 0)
    setHistogram(counts)
  }, [lut, showOriginal, ready])

  const applyPreset = (name: PresetName) => {
    setPoints(presets[name].points())
    setPreset(name)
    setShowOriginal(false)
  }

  const reset = () => {
    setPoints(getDefaultChannelPoints())
    setPreset('none')
  }

  const wide = rootWidth >= 600
  const editorSize = wide ? 264 : Math.max(180, Math.min(240, rootWidth - 34))
  const mid = applyLUT(128, 128, 128, lut)

  return (
    <div className={`rgb-demo${wide ? ' is-wide' : ''}`} ref={rootRef}>
      <div className="rgb-canvas-wrap">
        <canvas
          ref={canvasRef}
          className="rgb-canvas"
          role="img"
          aria-label="Procedural test image: a sunset over mountains and a lake, with colour swatches and a grey ramp, graded live by the curve"
        />
        <span className="rgb-canvas-tag">{showOriginal ? 'Original' : 'Graded'}</span>
      </div>

      <div className="rgb-editor">
        {rootWidth > 0 && (
          <RGBCurve
            width={editorSize}
            height={editorSize}
            points={points}
            onChange={(data) => {
              setPoints(data.points)
              setPreset('custom')
              setShowOriginal(false)
            }}
            showHistogram
            histogramData={histogram}
            styles={curveStyles}
          />
        )}
        <div className="rgb-hint">Click to add a point · drag to move · double-click to remove</div>
      </div>

      <div className="rgb-controls">
        <div className="rgb-presets" role="group" aria-label="Curve presets">
          {(Object.keys(presets) as PresetName[]).map((name) => (
            <button
              key={name}
              type="button"
              className="rgb-btn"
              aria-pressed={preset === name}
              onClick={() => applyPreset(name)}
            >
              {presets[name].label}
            </button>
          ))}
          <button type="button" className="rgb-btn is-ghost" onClick={reset}>
            Reset
          </button>
        </div>

        <div className="rgb-meta">
          <button
            type="button"
            className="rgb-compare"
            aria-pressed={showOriginal}
            onClick={() => setShowOriginal((s) => !s)}
          >
            {showOriginal ? 'Showing original' : 'Compare with original'}
          </button>
          <span className="rgb-mid" title="applyLUT(128, 128, 128, lut)">
            mid-grey 128 →{' '}
            <span className="rgb-mid-swatch" style={{ background: `rgb(${mid[0]}, ${mid[1]}, ${mid[2]})` }} />
            <code>
              {mid[0]}, {mid[1]}, {mid[2]}
            </code>
          </span>
        </div>
      </div>
    </div>
  )
}
