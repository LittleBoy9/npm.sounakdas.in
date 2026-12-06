import { useCallback, useEffect, useRef, useState } from 'react'
import { Masonry, type LayoutOutput } from 'smart-masonry-grid/react'
import { usePrefersReducedMotion } from '../demo-kit/hooks'
import './masonry-grid.css'

/**
 * Live smart-masonry-grid demo for the "responsive masonry layout in React" post:
 * the real <Masonry> with cards of different heights. Append cards, shuffle their
 * heights, and drag the container-width slider to watch the pixel breakpoints
 * (measured against the container, not the viewport) change the column count.
 */

type Card = { id: number; height: number; hue: number }

// Pixel breakpoints: { minContainerWidth: columns }
const breakpoints: Record<number, number> = { 0: 1, 260: 2, 440: 3, 600: 4 }
const breakpointEntries = Object.entries(breakpoints).map(([w, c]) => [Number(w), c] as const)

const GAP = 10
const MIN_H = 60
const MAX_H = 160
const START_COUNT = 9
const MAX_CARDS = 40

// Small seeded PRNG so the starting grid looks the same on every visit.
function mulberry32(seed: number) {
  return () => {
    seed |= 0
    seed = (seed + 0x6d2b79f5) | 0
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed)
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296
  }
}

const randomHeight = (rnd: () => number) => Math.round((MIN_H + rnd() * (MAX_H - MIN_H)) / 10) * 10

function makeCards(count: number, startId: number, rnd: () => number): Card[] {
  return Array.from({ length: count }, (_, i) => {
    const id = startId + i
    return { id, height: randomHeight(rnd), hue: (id * 47 + 190) % 360 }
  })
}

const initialCards = () => makeCards(START_COUNT, 1, mulberry32(9))

function activeBreakpoint(width: number): number {
  let active = breakpointEntries[0][0]
  for (const [min] of breakpointEntries) if (width >= min) active = min
  return active
}

export default function MasonryGrid() {
  const reduced = usePrefersReducedMotion()
  const [cards, setCards] = useState<Card[]>(initialCards)
  const [widthPct, setWidthPct] = useState(100)
  const [containerWidth, setContainerWidth] = useState(0)
  const [layout, setLayout] = useState<{ columns: number; height: number }>({ columns: 0, height: 0 })
  const frameRef = useRef<HTMLDivElement>(null)

  // Measure the grid's container ourselves to show which breakpoint applies.
  useEffect(() => {
    const el = frameRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => setContainerWidth(Math.round(el.clientWidth)))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  // Stable callback: a new function every render would trigger a fresh layout pass.
  const onLayout = useCallback((out: LayoutOutput) => {
    setLayout({ columns: out.columnHeights.length, height: Math.round(out.totalHeight) })
  }, [])

  const addCards = () =>
    setCards((prev) => {
      const nextId = prev.reduce((m, c) => Math.max(m, c.id), 0) + 1
      return [...prev, ...makeCards(Math.min(3, MAX_CARDS - prev.length), nextId, Math.random)]
    })

  const shuffleHeights = () => setCards((prev) => prev.map((c) => ({ ...c, height: randomHeight(Math.random) })))

  const reset = () => {
    setCards(initialCards())
    setWidthPct(100)
  }

  const current = containerWidth ? activeBreakpoint(containerWidth) : null

  return (
    <div className="msn-demo">
      <div className="msn-toolbar">
        <div className="msn-buttons">
          <button type="button" className="msn-btn is-primary" onClick={addCards} disabled={cards.length >= MAX_CARDS}>
            + Append 3 cards
          </button>
          <button type="button" className="msn-btn" onClick={shuffleHeights}>
            Shuffle heights
          </button>
          <button type="button" className="msn-btn is-ghost" onClick={reset}>
            Reset
          </button>
        </div>
        <span className="msn-count" aria-live="polite">
          {cards.length} cards
        </span>
      </div>

      <div className="msn-width">
        <label className="msn-width-label" htmlFor="msn-width-range">
          Container width
        </label>
        <input
          id="msn-width-range"
          type="range"
          min={35}
          max={100}
          value={widthPct}
          onChange={(e) => setWidthPct(Number(e.target.value))}
          aria-valuetext={`${widthPct}% of the frame, ${containerWidth}px, ${layout.columns} columns`}
        />
        <output className="msn-width-out" htmlFor="msn-width-range">
          {containerWidth ? `${containerWidth}px` : '—'}
        </output>
      </div>

      <div className="msn-breakpoints" aria-label="columns prop: container width breakpoints">
        <code className="msn-bp-prop">columns=</code>
        {breakpointEntries.map(([min, cols]) => (
          <span key={min} className={`msn-bp${current === min ? ' is-active' : ''}`}>
            {min}px → {cols} col{cols > 1 ? 's' : ''}
          </span>
        ))}
      </div>

      <div className="msn-stage" tabIndex={0} role="region" aria-label="Masonry grid preview">
        <div className="msn-frame" ref={frameRef} style={{ width: `${widthPct}%` }}>
          <Masonry columns={breakpoints} gap={GAP} animate={!reduced} onLayout={onLayout}>
            {cards.map((card, i) => (
              <div
                key={card.id}
                className="msn-card"
                style={{
                  height: card.height,
                  background: `linear-gradient(155deg, hsl(${card.hue} 85% 72%), hsl(${(card.hue + 35) % 360} 70% 52%))`,
                }}
              >
                <span className="msn-card-num">{i + 1}</span>
                <span className="msn-card-h">{card.height}px</span>
              </div>
            ))}
          </Masonry>
        </div>
      </div>

      <div className="msn-status">
        <strong>{layout.columns || '—'}</strong> column{layout.columns === 1 ? '' : 's'} · grid height{' '}
        <strong>{layout.height}px</strong> · numbers show source order, left to right
      </div>
    </div>
  )
}
