import { useRef, useState } from 'react'
import { useInViewOnce, usePrefersReducedMotion, useStepper } from '../demo-kit/hooks'
import './event-loop-delay.css'

/**
 * "How it works" diagram for the termiwatch post: why an idle app reads ~20 ms
 * of event loop delay. monitorEventLoopDelay({ resolution: 20 }) records the
 * full time between timer samples, so idle samples are the 20 ms interval
 * itself; a task blocking 80 ms of every 100 ms stretches the gaps. The
 * timeline is schematic; the meter values are the post's real measurements.
 */

type Mode = 'idle' | 'blocking'

const WINDOW = 300 // ms shown
const RES = 20 // sampling resolution
const SWEEP = WINDOW / RES + 1 // 16 states: playhead at 0, 20, … 300 ms
const HOLD = 7 // pause between the idle and blocking sweeps in auto-play

const idleTicks = Array.from({ length: SWEEP }, (_, i) => i * RES)
// Busy 80 ms of every 100 ms. A timer that comes due while the loop is busy
// fires only when the task ends; one due exactly as a task starts waits all of it.
const busy: Array<[number, number]> = [
  [0, 80],
  [100, 180],
  [200, 280],
]
const blockingTicks = [0, 80, 100, 180, 280, 300]

const modes: Record<
  Mode,
  {
    ticks: number[]
    mean: number
    meanText: string
    p99: number
    p99Text: string
    elu: number
    note: string
  }
> = {
  idle: {
    ticks: idleTicks,
    mean: 20.91,
    meanText: '20.91 ms',
    p99: 21.12,
    p99Text: '21.12 ms',
    elu: 1,
    note: 'Idle: every sample is ≈20 ms. That is the sampling interval itself, not lag — while ELU sits at 1%.',
  },
  blocking: {
    ticks: blockingTicks,
    mean: 54,
    meanText: '54 ms',
    p99: 101,
    p99Text: '≈101 ms',
    elu: 93,
    note: 'Busy 80 ms of every 100 ms: a timer due mid-task waits for it to end, so samples stretch to 80–100 ms. Mean 54 ms, p99 ≈101 ms, and ELU 0.93 — with no 20 ms baseline to subtract.',
  },
}

const DELAY_MAX = 110
const pct = (ms: number) => `${(ms / WINDOW) * 100}%`

export default function EventLoopDelay() {
  const ref = useRef<HTMLDivElement>(null)
  const inView = useInViewOnce(ref, 0.35)
  const reduced = usePrefersReducedMotion()
  const [chosen, setChosen] = useState<Mode | null>(null)
  const count = chosen ? SWEEP : SWEEP * 2 + HOLD
  const { step, restart } = useStepper(count, { active: inView, intervalMs: 210 })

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
  const playhead = playIndex * RES
  const complete = playIndex === SWEEP - 1
  const m = modes[mode]

  // Meters keep the last completed measurement while a sweep is running.
  const meterMode: Mode | null = complete ? mode : !chosen && mode === 'blocking' ? 'idle' : null
  const mm = meterMode ? modes[meterMode] : null

  const ticks = m.ticks
  const gaps = ticks.slice(1).map((end, i) => ({ start: ticks[i], end, ms: end - ticks[i] }))
  const due = mode === 'blocking' ? idleTicks.filter((t) => !ticks.includes(t)) : []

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

      <div
        className="eld-timeline"
        role="img"
        aria-label={
          mode === 'idle'
            ? 'Idle timeline: timer samples every 20 ms, so each recorded delay is about 20 ms.'
            : 'Blocking timeline: tasks busy 80 ms of every 100 ms delay the timer, so recorded gaps are 80, 20, 80, 100 and 20 ms.'
        }
      >
        <div className="eld-row">
          <span className="eld-row-label">event loop</span>
          <div className="eld-track eld-loop">
            {mode === 'idle' && <span className="eld-idle-text">idle — nothing to run</span>}
            {mode === 'blocking' &&
              busy.map(([a, b]) => {
                const w = Math.max(0, Math.min(playhead, b) - a)
                if (w === 0) return null
                return (
                  <span key={a} className="eld-busy" style={{ left: pct(a), width: pct(w) }}>
                    {w >= b - a && <span className="eld-busy-text">busy {b - a} ms</span>}
                  </span>
                )
              })}
          </div>
        </div>

        <div className="eld-row">
          <span className="eld-row-label">samples</span>
          <div className="eld-track eld-samples">
            {due.map((t) => (
              <span key={`d${t}`} className={`eld-due${t <= playhead ? ' is-shown' : ''}`} style={{ left: pct(t) }} />
            ))}
            {ticks.map((t) => (
              <span key={t} className={`eld-tick${t <= playhead ? ' is-shown' : ''}`} style={{ left: pct(t) }} />
            ))}
            <span className="eld-playhead" style={{ left: pct(playhead) }} aria-hidden="true" />
          </div>
        </div>

        <div className="eld-row">
          <span className="eld-row-label">recorded</span>
          <div className="eld-track eld-gaps">
            {gaps.map((g) => (
              <span
                key={g.start}
                className={`eld-gap${g.end <= playhead ? ' is-shown' : ''}${g.ms > RES ? ' is-long' : ''}`}
                style={{ left: pct(g.start), width: pct(g.ms) }}
              >
                <span className="eld-gap-text">{g.ms > RES ? `${g.ms} ms` : g.ms}</span>
              </span>
            ))}
          </div>
        </div>

        <div className="eld-row eld-axis-row" aria-hidden="true">
          <span className="eld-row-label" />
          <div className="eld-axis">
            {[0, 100, 200, 300].map((t) => (
              <span key={t} style={{ left: pct(t) }}>
                {t} ms
              </span>
            ))}
          </div>
        </div>

        <div className="eld-legend" aria-hidden="true">
          <span>
            <i className="eld-key-tick" /> sample = time since the previous one
          </span>
          {mode === 'blocking' && (
            <span>
              <i className="eld-key-due" /> timer due, loop still busy
            </span>
          )}
        </div>
      </div>

      <div className="eld-note" aria-live="polite">
        {m.note}
      </div>

      <div className="eld-meters">
        <Meter
          label="delay mean"
          value={mm?.meanText}
          fill={mm ? (mm.mean / DELAY_MAX) * 100 : 0}
          floor={(RES / DELAY_MAX) * 100}
          kind="delay"
        />
        <Meter
          label="delay p99"
          value={mm?.p99Text}
          fill={mm ? (mm.p99 / DELAY_MAX) * 100 : 0}
          floor={(RES / DELAY_MAX) * 100}
          kind="delay"
        />
        <Meter label="ELU" value={mm ? `${mm.elu}%` : undefined} fill={mm ? mm.elu : 0} kind="elu" />
      </div>
      <div className="eld-foot">
        Meter values are termiwatch’s real readings from the post. Delay bars show 0–110 ms with the 20 ms floor
        marked; ELU is 0–100% and needs no baseline.
      </div>
    </div>
  )
}

function Meter({
  label,
  value,
  fill,
  floor,
  kind,
}: {
  label: string
  value?: string
  fill: number
  floor?: number
  kind: 'delay' | 'elu'
}) {
  return (
    <div className={`eld-meter kind-${kind}`}>
      <div className="eld-meter-head">
        <span className="eld-meter-label">{label}</span>
        <span className="eld-meter-value">{value ?? '—'}</span>
      </div>
      <div className="eld-meter-bar" aria-hidden="true">
        <span className="eld-meter-fill" style={{ width: `${fill}%` }} />
        {floor !== undefined && (
          <span className="eld-meter-floor" style={{ left: `${floor}%` }}>
            <span>20 ms floor</span>
          </span>
        )}
      </div>
    </div>
  )
}
