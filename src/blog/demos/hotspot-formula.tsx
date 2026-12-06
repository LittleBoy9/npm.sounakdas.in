import { useRef, useState } from 'react'
import { useInViewOnce, usePrefersReducedMotion, useStepper } from '../demo-kit/hooks'
import './hotspot-formula.css'

/**
 * "How it works" diagram for the git-vision hotspots post. Each file is a box
 * whose width is its non-empty lines and height its commit count, so the box's
 * area is the hotspot score (churn × LOC). Numbers are the post's real sample
 * output; normalisation matches git-vision (round(score / max × 100)).
 */

type File = { path: string; name: string; churn: number; loc: number }

const files: File[] = [
  { path: 'src/billing/', name: 'invoice.js', churn: 18, loc: 317 },
  { path: 'src/api/', name: 'routes.js', churn: 11, loc: 130 },
  { path: 'src/billing/', name: 'tax.js', churn: 9, loc: 88 },
  { path: 'src/ui/', name: 'Button.jsx', churn: 7, loc: 66 },
]

const scores = files.map((f) => f.churn * f.loc)
const max = Math.max(...scores)
const normalized = scores.map((s) => Math.round((s / max) * 100))
const fmt = (n: number) => n.toLocaleString('en-US')

// Chart geometry (SVG user units)
const X0 = 46
const Y0 = 196
const PX_PER_LINE = 290 / 340
const PX_PER_COMMIT = 8
const BUTTON = 3

const steps = [
  'Hotspot score = commits touching the file × its non-empty lines today.',
  ...files.map(
    (f, i) => `${f.name}: ${f.churn} commits × ${f.loc} lines = ${fmt(scores[i])}. The box’s area is the score.`
  ),
  `Scaled so the top file is 100: ${files.map((f, i) => `${f.name} ${normalized[i]}`).join(', ')}.`,
]
const LAST = steps.length - 1

export default function HotspotFormula() {
  const ref = useRef<HTMLDivElement>(null)
  const inView = useInViewOnce(ref, 0.35)
  const reduced = usePrefersReducedMotion()
  const { step: autoStep, restart } = useStepper(steps.length, { active: inView, intervalMs: 1500 })
  const [manual, setManual] = useState<number | null>(null)
  const [since, setSince] = useState(false)

  const step = since ? LAST : manual ?? (reduced ? LAST : autoStep)
  const scaled = step === LAST

  const next = () => {
    setSince(false)
    setManual(step >= LAST ? 0 : step + 1)
  }
  const replay = () => {
    setSince(false)
    if (reduced) {
      setManual(0)
      return
    }
    setManual(null)
    restart()
  }

  const label = since
    ? '--since 6months counts only recent commits; file sizes don’t change. Button.jsx made 5 of its 7 commits in the last 30 days, so it becomes the #1 hotspot. To fall below it (5 × 66 = 330), 317-line invoice.js can have had at most one commit in that window.'
    : steps[step]

  return (
    <div className={`hsf-demo${since ? ' is-since' : ''}${scaled ? ' is-scaled' : ''}`} ref={ref}>
      <div className="hsf-formula" aria-hidden="true">
        <span className="hsf-term">score</span>
        <span className="hsf-op">=</span>
        <span className="hsf-term hsf-churn">commits</span>
        <span className="hsf-op">×</span>
        <span className="hsf-term hsf-loc">non-empty lines</span>
        <span className="hsf-note">top file = 100 · tests × 0.3</span>
      </div>

      <div className="hsf-body">
        <svg
          className="hsf-chart"
          viewBox="0 0 360 232"
          role="img"
          aria-labelledby="hsf-title"
        >
          <title id="hsf-title">
            Hotspot boxes: width is non-empty lines, height is commits, so area is the score. invoice.js 18 × 317 =
            5,706 (100), routes.js 11 × 130 = 1,430 (25), tax.js 9 × 88 = 792 (14), Button.jsx 7 × 66 = 462 (8).
          </title>

          {/* grid + axes */}
          {[5, 10, 15, 20].map((c) => (
            <g key={c}>
              <line className="hsf-grid" x1={X0} x2={X0 + 300} y1={Y0 - c * PX_PER_COMMIT} y2={Y0 - c * PX_PER_COMMIT} />
              <text className="hsf-tick" x={X0 - 6} y={Y0 - c * PX_PER_COMMIT + 4} textAnchor="end">
                {c}
              </text>
            </g>
          ))}
          {[100, 200, 300].map((l) => (
            <g key={l}>
              <line className="hsf-grid" x1={X0 + l * PX_PER_LINE} x2={X0 + l * PX_PER_LINE} y1={Y0} y2={Y0 - 160} />
              <text className="hsf-tick" x={X0 + l * PX_PER_LINE} y={Y0 + 15} textAnchor="middle">
                {l}
              </text>
            </g>
          ))}
          <line className="hsf-axis" x1={X0} x2={X0 + 300} y1={Y0} y2={Y0} />
          <line className="hsf-axis" x1={X0} x2={X0} y1={Y0} y2={Y0 - 166} />
          <text className="hsf-axis-label hsf-loc-label" x={X0 + 300} y={Y0 + 31} textAnchor="end">
            non-empty lines →
          </text>
          <text className="hsf-axis-label hsf-churn-label" x={X0 - 6} y={Y0 - 172} textAnchor="start">
            ↑ commits
          </text>

          {/* boxes, biggest first so smaller ones sit on top */}
          {files.map((f, i) => {
            const w = f.loc * PX_PER_LINE
            const h = f.churn * PX_PER_COMMIT
            const shown = step >= i + 1
            const active = !since && step === i + 1
            const cls = [
              'hsf-box',
              `rank-${i + 1}`,
              shown ? 'is-shown' : '',
              active ? 'is-active' : '',
              since && i !== BUTTON ? 'is-ghost' : '',
              since && i === BUTTON ? 'is-top' : '',
            ].join(' ')
            return (
              <g key={f.name} className={cls}>
                <rect className="hsf-rect" x={X0} y={Y0 - h} width={w} height={h} rx="2" />
              </g>
            )
          })}
          {/* rank markers on each box's top-right corner */}
          {files.map((f, i) => {
            const cx = X0 + f.loc * PX_PER_LINE
            const cy = Y0 - f.churn * PX_PER_COMMIT
            const shown = step >= i + 1
            return (
              <g
                key={f.name}
                className={`hsf-marker rank-${i + 1}${shown ? ' is-shown' : ''}${
                  since && i === BUTTON ? ' is-top' : since ? ' is-ghost' : ''
                }`}
              >
                <circle cx={cx} cy={cy} r="8.5" />
                <text x={cx} y={cy + 3.8} textAnchor="middle">
                  {since ? (i === BUTTON ? '1' : '') : i + 1}
                </text>
              </g>
            )
          })}
          {!since && (
            <text className={`hsf-inline${step >= 1 ? ' is-shown' : ''}`} x={X0 + 317 * PX_PER_LINE - 14} y={Y0 - 18 * PX_PER_COMMIT + 18} textAnchor="end">
              invoice.js · 18 × 317
            </text>
          )}
        </svg>

        <ol className="hsf-list" aria-label="Hotspot ranking">
          {files.map((f, i) => {
            const shown = step >= i + 1
            const isTop = since && i === BUTTON
            return (
              <li
                key={f.name}
                className={`hsf-row rank-${i + 1}${shown ? ' is-shown' : ''}${!since && step === i + 1 ? ' is-active' : ''}${
                  isTop ? ' is-top' : ''
                }${since && !isTop ? ' is-ghost' : ''}`}
              >
                <span className="hsf-rank" aria-hidden="true">
                  {since ? (isTop ? 1 : '–') : i + 1}
                </span>
                <span className="hsf-file" title={f.path + f.name}>
                  <span className="hsf-path">{f.path}</span>
                  {f.name}
                </span>
                <span className="hsf-math">
                  {since ? (
                    isTop ? (
                      '5 in last 30 days'
                    ) : (
                      'ranked lower'
                    )
                  ) : (
                    <>
                      <span className="hsf-churn">{f.churn}</span> × <span className="hsf-loc">{f.loc}</span> ={' '}
                      <strong>{fmt(scores[i])}</strong>
                    </>
                  )}
                </span>
                <span className="hsf-bar" aria-hidden="true">
                  <span
                    className="hsf-bar-fill"
                    style={{ width: since ? (isTop ? '100%' : '0%') : scaled ? `${normalized[i]}%` : '0%' }}
                  />
                </span>
                <span className="hsf-score">{since ? (isTop ? '#1' : '') : scaled ? normalized[i] : ''}</span>
              </li>
            )
          })}
        </ol>
      </div>

      <div className="hsf-label" aria-live="polite">
        {!since && (
          <span className="hsf-count">
            {step + 1}/{steps.length}
          </span>
        )}
        {label}
      </div>

      <div className="hsf-controls">
        <div className="hsf-toggle" role="group" aria-label="History window">
          <button type="button" className="hsf-seg" aria-pressed={!since} onClick={() => setSince(false)}>
            all history
          </button>
          <button type="button" className="hsf-seg" aria-pressed={since} onClick={() => setSince(true)}>
            --since 6months
          </button>
        </div>
        <div className="hsf-buttons">
          <button type="button" className="hsf-btn" onClick={next} aria-label="Next step">
            Step
          </button>
          <button type="button" className="hsf-btn" onClick={replay} aria-label="Replay from the start">
            Replay
          </button>
        </div>
      </div>
      <div className="hsf-foot">Test files count at 0.3×. Tooling config such as tsconfig.json and vite.config.* is skipped.</div>
    </div>
  )
}
