import { useRef, useState } from 'react'
import { useInViewOnce, useStepper } from '../demo-kit/hooks'
import './masonry-placement.css'

/**
 * Animated diagram (not the library) for the masonry post: items are placed one
 * at a time into whichever column is currently shortest, which is what
 * smart-masonry-grid's layout engine does. Next to it, the same items in a real
 * CSS `column-count: 3` box, where order runs down each column instead.
 */

const HEIGHTS = [90, 150, 60, 120, 80, 60, 130, 70, 100, 60]
const COLUMNS = 3
const SCALE = 0.62 // px on screen per px of item height
const HUES = [262, 320, 350, 28, 48, 140, 172, 200, 226, 290]

type Placed = { index: number; height: number; column: number; top: number }

// Same rule as the library: scan left to right, strictly shorter wins, so ties go left.
function place(heights: number[], columns: number) {
  const colHeights = new Array<number>(columns).fill(0)
  const placed: Placed[] = []
  const snapshots: number[][] = [colHeights.slice()]
  heights.forEach((height, index) => {
    let shortest = 0
    for (let c = 1; c < columns; c++) if (colHeights[c] < colHeights[shortest]) shortest = c
    placed.push({ index, height, column: shortest, top: colHeights[shortest] })
    colHeights[shortest] += height
    snapshots.push(colHeights.slice())
  })
  return { placed, snapshots }
}

const { placed, snapshots } = place(HEIGHTS, COLUMNS)
const laneHeight = Math.max(...snapshots[snapshots.length - 1]) * SCALE
const STEPS = HEIGHTS.length + 1 // 0 = empty, n = n items placed

const shortestOf = (heights: number[]) => heights.reduce((best, h, c) => (h < heights[best] ? c : best), 0)
const itemColor = (i: number) =>
  `linear-gradient(160deg, hsl(${HUES[i]} 80% 70%), hsl(${(HUES[i] + 30) % 360} 68% 54%))`

export default function MasonryPlacement() {
  const ref = useRef<HTMLDivElement>(null)
  const inView = useInViewOnce(ref, 0.35)
  const { step: autoStep, restart } = useStepper(STEPS, { active: inView, intervalMs: 850 })
  const [manual, setManual] = useState<number | null>(null)

  const step = manual ?? autoStep
  const heights = snapshots[step]
  const done = step >= HEIGHTS.length
  const nextShortest = shortestOf(heights)
  const last = step > 0 ? placed[step - 1] : null

  const onStep = () =>
    setManual((m) => {
      const current = m ?? autoStep
      return current >= HEIGHTS.length ? 0 : current + 1
    })
  const onReplay = () => {
    setManual(null)
    restart()
  }

  let status: string
  if (step === 0) status = 'All columns start at 0px. Item 1 goes into column 1.'
  else if (last) {
    const before = snapshots[step - 1]
    status =
      `Item ${last.index + 1} (${last.height}px) → column ${last.column + 1}, ` +
      `the shortest at ${before[last.column]}px.` +
      (done ? ' Done: the columns end up nearly level.' : '')
  } else status = ''

  return (
    <div className="mpl-demo" ref={ref}>
      <div className="mpl-panels">
        <section className="mpl-panel" aria-labelledby="mpl-title-smart">
          <h4 className="mpl-panel-title" id="mpl-title-smart">
            Shortest column first <span>smart-masonry-grid</span>
          </h4>

          <ol className="mpl-queue" aria-label="Items waiting to be placed">
            {HEIGHTS.map((h, i) =>
              i < step ? null : (
                <li key={i} className={`mpl-chip${i === step ? ' is-next' : ''}`} style={{ background: itemColor(i) }}>
                  {i + 1}
                  <span>{h}</span>
                </li>
              )
            )}
            {done && <li className="mpl-queue-empty">queue empty</li>}
          </ol>

          <div className="mpl-lanes" style={{ height: laneHeight }}>
            {Array.from({ length: COLUMNS }, (_, c) => (
              <div
                key={c}
                className={`mpl-lane${!done && c === nextShortest ? ' is-target' : ''}`}
                aria-hidden="true"
              >
                {placed
                  .filter((p) => p.column === c && p.index < step)
                  .map((p) => (
                    <div
                      key={p.index}
                      className={`mpl-item${last && p.index === last.index ? ' is-last' : ''}`}
                      style={{ top: p.top * SCALE, height: p.height * SCALE, background: itemColor(p.index) }}
                    >
                      {p.index + 1}
                    </div>
                  ))}
              </div>
            ))}
          </div>

          <div className="mpl-counters">
            {heights.map((h, c) => (
              <div key={c} className={`mpl-counter${!done && c === nextShortest ? ' is-target' : ''}`}>
                <span className="mpl-counter-label">col {c + 1}</span>
                <span className="mpl-counter-value">{h}px</span>
              </div>
            ))}
          </div>
        </section>

        <section className="mpl-panel mpl-panel-css" aria-labelledby="mpl-title-css">
          <h4 className="mpl-panel-title" id="mpl-title-css">
            CSS <code>column-count: 3</code>
          </h4>
          <div className="mpl-css-columns" aria-hidden="true">
            {HEIGHTS.map((h, i) => (
              <div key={i} className="mpl-css-item" style={{ height: h * 0.42, background: itemColor(i) }}>
                {i + 1}
              </div>
            ))}
          </div>
          <div className="mpl-css-note">Fills top to bottom, so 1, 2, 3… run down the left column instead of across the top.</div>
        </section>
      </div>

      <div className="mpl-footer">
        <div className="mpl-status" aria-live={manual !== null ? 'polite' : 'off'}>
          <span className="mpl-step">
            {Math.min(step, HEIGHTS.length)}/{HEIGHTS.length}
          </span>
          {status}
        </div>
        <div className="mpl-buttons">
          <button type="button" className="mpl-btn" onClick={onStep}>
            {done ? '⟲ Start over' : 'Step →'}
          </button>
          <button type="button" className="mpl-btn is-primary" onClick={onReplay}>
            ▶ Replay
          </button>
        </div>
      </div>
    </div>
  )
}
