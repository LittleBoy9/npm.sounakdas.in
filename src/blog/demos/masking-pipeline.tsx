import { useRef, useState, type ReactNode } from 'react'
import { useInViewOnce, usePrefersReducedMotion, useStepper } from '../demo-kit/hooks'
import './masking-pipeline.css'

/**
 * "How it works" diagram for the dev-log-monitor post's "Secrets and the UI"
 * section. Three log calls pass through the masker before they are stored and
 * shown. Every output string below was produced by dev-log-monitor 1.2.0's own
 * masker (maskData): sensitive keys are fully masked by default, and the partial
 * variant is the configureMasking({ fullMask: false }) opt-in.
 */

type Rule = 'key' | 'pair' | 'pattern'

const rules: Array<{ id: Rule; name: string; detail: string }> = [
  { id: 'key', name: 'sensitive key', detail: 'password, token, apiKey… in metadata' },
  { id: 'pair', name: 'key=value in a string', detail: 'password=…, ?api_key=…, "token":"…"' },
  { id: 'pattern', name: 'value pattern', detail: 'Bearer, JWT, card number, email…' },
]

type Seg =
  | string
  | { orig: string; out: string; partialOut?: string; rule: Rule }
  | { kept: string }

type Entry = { id: string; source: string; step: number; call: Seg[]; stored: Seg[] }

const entries: Entry[] = [
  {
    id: 'login',
    source: 'console',
    step: 1,
    call: [
      "console.log('login', { email: '",
      { orig: 'ada@example.com', out: 'ada***@example.com', rule: 'pattern' },
      "', password: '",
      { orig: 'hunter2', out: '********', partialOut: 'hu***r2', rule: 'key' },
      "', ",
      { kept: 'id: 7' },
      ' })',
    ],
    stored: [
      "login { email: '",
      { orig: 'ada@example.com', out: 'ada***@example.com', rule: 'pattern' },
      "', password: '",
      { orig: 'hunter2', out: '********', partialOut: 'hu***r2', rule: 'key' },
      "', ",
      { kept: 'id: 7' },
      ' }',
    ],
  },
  {
    id: 'url',
    source: 'devLogger',
    step: 2,
    call: ["devLogger.info('call https://x.test/api?api_key=", { orig: 'sk_live_123', out: '[REDACTED]', rule: 'pair' }, "')"],
    stored: ['call https://x.test/api?api_key=', { orig: 'sk_live_123', out: '[REDACTED]', rule: 'pair' }],
  },
  {
    id: 'auth',
    source: 'console',
    step: 3,
    call: [
      "console.log('Authorization: ",
      { orig: 'Bearer 9f8e7d6c5b4a', out: '[REDACTED_CREDENTIAL]', rule: 'pattern' },
      "')",
    ],
    stored: ['Authorization: ', { orig: 'Bearer 9f8e7d6c5b4a', out: '[REDACTED_CREDENTIAL]', rule: 'pattern' }],
  },
]

const ruleLabel: Record<Rule, string> = { key: 'key', pair: 'key=value', pattern: 'pattern' }

const firing: Record<number, Rule[]> = { 1: ['key', 'pattern'], 2: ['pair'], 3: ['pattern'] }

const STEPS = 5
const LAST = STEPS - 1

function labelFor(step: number, full: boolean): string {
  switch (step) {
    case 0:
      return 'Three log calls, as your app writes them.'
    case 1:
      return full
        ? 'password is a sensitive key, so its whole value is replaced with a fixed-length ********, which hides its length too. The email matches a value pattern; id: 7 isn’t sensitive and is kept.'
        : 'With configureMasking({ fullMask: false }), sensitive values keep their first and last two characters, so hunter2 is stored as hu***r2. The email matches a value pattern; id: 7 isn’t sensitive and is kept.'
    case 2:
      return 'api_key= inside a string (here a URL query) counts as a sensitive key too, so its value becomes [REDACTED].'
    case 3:
      return 'A Bearer credential matches a value pattern, whatever key it follows: Authorization: [REDACTED_CREDENTIAL].'
    default:
      return 'Every entry is masked before it is stored and shown — console.*, devLogger, the Nest logger and wrapped loggers alike. It is pattern matching, not a guarantee.'
  }
}

function renderSegs(segs: Seg[], mode: 'call' | 'stored', processed: boolean, full: boolean): ReactNode[] {
  return segs.map((s, i) => {
    if (typeof s === 'string') return <span key={i}>{s}</span>
    if ('kept' in s) {
      return (
        <span key={i} className={`mkp-kept${processed ? ' is-on' : ''}`}>
          {s.kept}
          {mode === 'stored' && <span className="mkp-tag tag-kept">kept</span>}
        </span>
      )
    }
    if (mode === 'call') {
      return (
        <span key={i} className={`mkp-secret rule-${s.rule}${processed ? ' is-on' : ''}`}>
          {s.orig}
        </span>
      )
    }
    return (
      <span key={i} className={`mkp-masked rule-${s.rule}`}>
        {!full && s.partialOut ? s.partialOut : s.out}
        <span className={`mkp-tag rule-${s.rule}`}>{ruleLabel[s.rule]}</span>
      </span>
    )
  })
}

export default function MaskingPipeline() {
  const ref = useRef<HTMLDivElement>(null)
  const inView = useInViewOnce(ref, 0.35)
  const reduced = usePrefersReducedMotion()
  const { step: autoStep, restart } = useStepper(STEPS, { active: inView, intervalMs: 2300 })
  const [manual, setManual] = useState<number | null>(null)
  const [full, setFull] = useState(true)

  const step = manual ?? (reduced ? LAST : autoStep)
  const active = new Set(firing[step] ?? [])

  const next = () => setManual(step >= LAST ? 0 : step + 1)
  const replay = () => {
    if (reduced) {
      setManual(0)
      return
    }
    setManual(null)
    restart()
  }

  return (
    <div className="mkp-demo" ref={ref}>
      <ul className="mkp-rules" aria-label="Masking rules">
        {rules.map((r) => (
          <li key={r.id} className={`mkp-rule rule-${r.id}${active.has(r.id) ? ' is-firing' : ''}`}>
            <span className="mkp-rule-name">{r.name}</span>
            <span className="mkp-rule-detail">{r.detail}</span>
          </li>
        ))}
      </ul>

      <ol className="mkp-entries">
        {entries.map((e) => {
          const processed = step >= e.step
          return (
            <li
              key={e.id}
              className={`mkp-entry${processed ? ' is-processed' : ''}${step === e.step ? ' is-active' : ''}`}
            >
              <div className="mkp-line mkp-call">
                <span className="mkp-source">{e.source}</span>
                <span className="mkp-code">{renderSegs(e.call, 'call', processed, full)}</span>
              </div>
              <div className="mkp-line mkp-stored" aria-hidden={!processed}>
                <span className="mkp-arrow" aria-hidden="true">
                  ↳ stored
                </span>
                <span className="mkp-code">{renderSegs(e.stored, 'stored', processed, full)}</span>
              </div>
            </li>
          )
        })}
      </ol>

      <div className="mkp-label" aria-live="polite">
        <span className="mkp-count">
          {step + 1}/{STEPS}
        </span>
        {labelFor(step, full)}
      </div>

      <div className="mkp-controls">
        <div className="mkp-toggle" role="group" aria-label="Masking style for sensitive keys">
          <button type="button" className="mkp-seg" aria-pressed={full} onClick={() => setFull(true)}>
            full (default)
          </button>
          <button type="button" className="mkp-seg" aria-pressed={!full} onClick={() => setFull(false)}>
            fullMask: false
          </button>
        </div>
        <div className="mkp-buttons">
          <button type="button" className="mkp-btn" onClick={next} aria-label="Next step">
            Step
          </button>
          <button type="button" className="mkp-btn" onClick={replay} aria-label="Replay from the start">
            Replay
          </button>
        </div>
      </div>
    </div>
  )
}
