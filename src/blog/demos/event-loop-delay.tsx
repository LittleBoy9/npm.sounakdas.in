import { useId, useRef, useState } from 'react'
import { useInViewOnce, usePrefersReducedMotion, useStepper } from '../demo-kit/hooks'
import './event-loop-delay.css'

/**
 * "How it works" diagram for the termiwatch post: how termiwatch 1.1.0 measures
 * event loop lag. It arms its own timer roughly every 20 ms (jittered ±25%) and
 * records lag = fired − due for each one. On an idle loop every timer fires on
 * time (≈0 ms lag); when a task blocks 80 ms of every 100 ms, a timer due
 * mid-task fires only when the task ends (up to 80 ms of lag), while one due
 * between tasks still fires on time. The timeline is schematic; the meter
 * values are the real dashboard readings quoted in the post, never computed
 * from the timeline.
 */

type Mode = 'idle' | 'blocking'
type Sample = { due: number; fired: number }

const WINDOW = 300 // ms shown
const STEP = 10 // ms the playhead moves per step
const SWEEP = WINDOW / STEP + 1 // 31 states: playhead at 0, 10, … 300 ms
const HOLD = 7 // pause between the idle and blocking sweeps in auto-play

// Idle: the timer is re-armed after each firing with a jittered ~20 ms interval
// and always fires when due.
const idleIntervals = [18, 22, 19, 21, 24, 17, 20, 23, 16, 22, 19, 21, 18, 20, 20]
const idleSamples: Sample[] = idleIntervals.reduce<Sample[]>((acc, ms) => {
  const due = (acc.length ? acc[acc.length - 1].fired : 0) + ms
  return [...acc, { due, fired: due }]
}, [])

// Blocking: busy 80 ms of every 100 ms. A timer that comes due while a task is
// running fires when the task ends; the next one is armed from that moment.
const busy: Array<[number, number]> = [
  [20, 100],
  [120, 200],
  [220, 300],
]
const blockingSamples: Sample[] = [
  { due: 22, fired: 100 }, // armed at 0, +22 ms: due 2 ms into a task → 78 ms late
  { due: 116, fired: 116 }, // armed at 100, +16 ms: lands in the gap → on time
  { due: 139, fired: 200 }, // armed at 116, +23 ms → 61 ms late
  { due: 221, fired: 300 }, // armed at 200, +21 ms → 79 ms late
]

type Reading = { text: string; fill: number; range: string }

// Real termiwatch 1.1.0 dashboard readings (Apple M3, Node 24.22.2), quoted in the post.
const modes: Record<
  Mode,
  { samples: Sample[]; mean: Reading; p99: Reading; elu: Reading; note: string; title: string }
> = {
  idle: {
    samples: idleSamples,
    mean: { text: '≈1 ms', fill: 1, range: '0.91–1.25 ms per refresh' },
    p99: { text: '1–2 ms', fill: 1.6, range: 'most refreshes' },
    elu: { text: '1%', fill: 1, range: '0–1%' },
    note: 'Idle: every timer fires when it is due, so each sample records about 0 ms of lag. Real timers run a hair late, so the dashboard reads about 1 ms, and ELU sits at 1%.',
    title:
      'Idle timeline: a timer re-armed about every 20 ms fires on time each time, so every recorded lag is about 0 ms.',
  },
  blocking: {
    samples: blockingSamples,
    mean: { text: '≈50 ms', fill: 50, range: '35–64 ms per refresh' },
    p99: { text: '≈81 ms', fill: 81, range: '76–82 ms per refresh' },
    elu: { text: '80%', fill: 80, range: '79–82%' },
    note: 'Busy 80 ms of every 100 ms: a timer due mid-task can only fire when the task ends, so it records lag = fired − due, up to the full 80 ms. One due between tasks fires on time and records ≈0. Real readings: mean ≈50 ms, p99 ≈81 ms, ELU 80%.',
    title:
      'Blocking timeline: tasks run 80 ms of every 100 ms. Timers due mid-task fire when the task ends, recording 78, 61 and 79 ms of lag; one due between tasks fires on time and records 0.',
  },
}

const DELAY_MAX = 100
const pct = (ms: number) => `${(ms / WINDOW) * 100}%`

export default function EventLoopDelay() {
  const ref = useRef<HTMLDivElement>(null)
  const titleId = useId()
  const inView = useInViewOnce(ref, 0.35)
  const reduced = usePrefersReducedMotion()
  const [chosen, setChosen] = useState<Mode | null>(null)
  const count = chosen ? SWEEP : SWEEP * 2 + HOLD
  const { step, restart } = useStepper(count, { active: inView, intervalMs: 110 })

  // Before the diagram is reached (or with reduced motion) show the complete picture.
  const s = reduced ? count - 1 : step
  let mode: Mode
  let playIndex: number
  if (chosen) {
    mode = chosen
    playIndex = s
  } else if (s < SWEEP + HOLD) {
    mode = 'idle'
    playIndex = Math.min(s, SWEEP - 1)
  } else {
    mode = 'blocking'
    playIndex = s - SWEEP - HOLD
  }
  const playhead = playIndex * STEP
  const complete = playIndex === SWEEP - 1
  const m = modes[mode]

  // Meters stay empty while a sweep runs and show the selected mode's readings
  // once it completes, so they never show one mode's numbers under the other.
  const meterMode: Mode | null = complete ? mode : null
  const mm = meterMode ? modes[meterMode] : null

  const choose = (next: Mode) => {
    setChosen(next)
    restart()
  }
  const replay = () => {
    setChosen(null)
    restart()
  }

  return (
    <div className={`eld-demo mode-${mode}`} ref={ref}>
      <div className="eld-top">
        <div className="eld-toggle" role="group" aria-label="Workload">
          <button type="button" className="eld-seg" aria-pressed={mode === 'idle'} onClick={() => choose('idle')}>
            Idle
          </button>
          <button
            type="button"
            className="eld-seg"
            aria-pressed={mode === 'blocking'}
            onClick={() => choose('blocking')}
          >
            Blocking 80 of every 100 ms
          </button>
        </div>
        <button type="button" className="eld-btn" onClick={replay} aria-label="Replay the animation">
          Replay
        </button>
      </div>

      <div className="eld-timeline">
        <svg className="eld-svg" width="100%" height="164" role="img" aria-labelledby={titleId}>
          <title id={titleId}>{m.title}</title>

          {/* event loop row */}
          <rect className="eld-loop" x="0" y="18" width="100%" height="26" rx="7" />
          {mode === 'idle' && (
            <text className="eld-idle-text" x="50%" y="35" textAnchor="middle">
              idle — nothing to run
            </text>
          )}
          {mode === 'blocking' &&
            busy.map(([a, b]) => {
              const w = Math.max(0, Math.min(playhead, b) - a)
              if (w === 0) return null
              return (
                <g key={a}>
                  <rect className="eld-busy" x={pct(a)} y="18" width={pct(w)} height="26" />
                  <rect className="eld-busy-edge" x={pct(a)} y="18" width="2" height="26" />
                  {w >= b - a && (
                    <>
                      <rect className="eld-busy-edge" x={pct(b)} y="18" width="2" height="26" transform="translate(-2 0)" />
                      <text className="eld-busy-text" x={pct((a + b) / 2)} y="35" textAnchor="middle">
                        <tspan className="eld-wide">busy </tspan>
                        {b - a} ms
                      </text>
                    </>
                  )}
                </g>
              )
            })}

          {/* timer row */}
          <line className="eld-axis-line" x1="0" x2="100%" y1="80" y2="80" />
          {m.samples.map((smp) => {
            const late = smp.fired > smp.due
            const shownDue = playhead >= smp.due
            const lagEnd = Math.min(playhead, smp.fired)
            return (
              <g key={`${mode}-${smp.due}`}>
                {late && shownDue && lagEnd > smp.due && (
                  <line className="eld-lag-line" x1={pct(smp.due)} x2={pct(lagEnd)} y1="80" y2="80" />
                )}
                {late && <circle className={`eld-due${shownDue ? ' is-shown' : ''}`} cx={pct(smp.due)} cy="80" r="4.5" />}
                <circle
                  className={`eld-fired${playhead >= smp.fired ? ' is-shown' : ''}`}
                  cx={pct(smp.fired)}
                  cy="80"
                  r="5"
                />
              </g>
            )
          })}

          {/* lag row */}
          {m.samples.map((smp) => {
            const lag = smp.fired - smp.due
            const shown = playhead >= smp.fired
            return (
              <g key={`${mode}-${smp.due}`} className={`eld-lag${shown ? ' is-shown' : ''}${lag > 0 ? ' is-late' : ''}`}>
                {lag > 0 ? (
                  <>
                    <rect className="eld-lag-bar" x={pct(smp.due)} y="114" width={pct(lag)} height="7" rx="2" />
                    <text className="eld-lag-text" x={pct((smp.due + smp.fired) / 2)} y="136" textAnchor="middle">
                      {lag} ms
                    </text>
                  </>
                ) : (
                  <text className="eld-lag-text" x={pct(smp.fired)} y="136" textAnchor="middle">
                    0
                  </text>
                )}
              </g>
            )
          })}

          {/* axis */}
          {[0, 100, 200, 300].map((t, i, all) => (
            <text
              key={t}
              className="eld-axis-text"
              x={pct(t)}
              y="160"
              textAnchor={i === 0 ? 'start' : i === all.length - 1 ? 'end' : 'middle'}
              aria-hidden="true"
            >
              {t} ms
            </text>
          ))}

          <line className="eld-playhead" x1={pct(playhead)} x2={pct(playhead)} y1="15" y2="142" aria-hidden="true" />

          {/* row labels last, so the playhead never draws over them */}
          <text className="eld-row-label" x="0" y="11">
            event loop
          </text>
          <text className="eld-row-label" x="0" y="64">
            timer
          </text>
          <text className="eld-row-label" x="0" y="106">
            lag recorded = fired − due
          </text>
        </svg>

        <div className="eld-legend" aria-hidden="true">
          <span>
            <i className="eld-key-fired" /> timer fired
          </span>
          {mode === 'blocking' && (
            <span>
              <i className="eld-key-due" /> timer due, loop still busy
            </span>
          )}
          <span>schematic · ~20 ms interval, jittered</span>
        </div>
      </div>

      <div className="eld-note" aria-live="polite">
        {m.note}
      </div>

      <div className="eld-meters">
        <Meter label="delay mean" reading={mm?.mean} max={DELAY_MAX} kind="delay" />
        <Meter label="delay p99" reading={mm?.p99} max={DELAY_MAX} kind="delay" />
        <Meter label="ELU" reading={mm?.elu} max={100} kind="elu" />
      </div>
      <div className="eld-foot">
        The timeline is schematic. Meter values are termiwatch 1.1.0’s real dashboard readings from the post (Apple
        M3, Node 24), not computed from it. Delay bars show 0–100 ms; ELU is 0–100%.
      </div>
    </div>
  )
}

function Meter({
  label,
  reading,
  max,
  kind,
}: {
  label: string
  reading?: Reading
  max: number
  kind: 'delay' | 'elu'
}) {
  return (
    <div className={`eld-meter kind-${kind}`}>
      <div className="eld-meter-head">
        <span className="eld-meter-label">{label}</span>
        <span className="eld-meter-value">{reading?.text ?? '—'}</span>
      </div>
      <div className="eld-meter-bar" aria-hidden="true">
        <span className="eld-meter-fill" style={{ width: `${reading ? (reading.fill / max) * 100 : 0}%` }} />
      </div>
      <div className="eld-meter-range">{reading?.range ?? ' '}</div>
    </div>
  )
}
