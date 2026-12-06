import { useRef, useState } from 'react'
import { useInViewOnce, usePrefersReducedMotion, useStepper } from '../demo-kit/hooks'
import './stream-split.css'

/**
 * "How it works" diagram for the logpaint post (1.1.0 behaviour): debug, info
 * and success go to stdout, warn and error to stderr, and each stream decides
 * on its own whether to color — only when it is a terminal (TTY). Lines and
 * colors are the post's basic-usage example.
 */

type Stream = 'stdout' | 'stderr'

const lines: Array<{ level: string; call: string; prefix: string; text: string; stream: Stream }> = [
  { level: 'info', call: "log.info('Server started on port 3000')", prefix: '[INFO]', text: 'Server started on port 3000', stream: 'stdout' },
  { level: 'success', call: "log.success('Database connected')", prefix: '[SUCCESS]', text: 'Database connected', stream: 'stdout' },
  { level: 'warn', call: "log.warn('Deprecated API endpoint used')", prefix: '[WARN]', text: 'Deprecated API endpoint used', stream: 'stderr' },
  { level: 'error', call: "log.error('Failed to read config file')", prefix: '[ERROR]', text: 'Failed to read config file', stream: 'stderr' },
  { level: 'debug', call: "log.debug('Cache miss for key', 'user:42')", prefix: '[DEBUG]', text: 'Cache miss for key user:42', stream: 'stdout' },
]

type Dest = { id: string; command: string; files: Partial<Record<Stream, string>>; note: string }

const dests: Dest[] = [
  {
    id: 'tty',
    command: 'node app.js',
    files: {},
    note: 'Both streams are the terminal, so both are colored.',
  },
  {
    id: 'out',
    command: 'node app.js > out.log',
    files: { stdout: 'out.log' },
    note: 'stdout is now a file, so its lines are plain text with no escape codes. stderr is still the terminal and stays colored.',
  },
  {
    id: 'err',
    command: 'node app.js 2> errors.log',
    files: { stderr: 'errors.log' },
    note: 'errors.log captures only warn and error, as plain text. stdout is still the terminal and stays colored.',
  },
]

const STEPS = lines.length + 1

export default function StreamSplit() {
  const ref = useRef<HTMLDivElement>(null)
  const inView = useInViewOnce(ref, 0.35)
  const reduced = usePrefersReducedMotion()
  const { step: autoStep, restart } = useStepper(STEPS, { active: inView, intervalMs: 850 })
  const [destId, setDestId] = useState('out')

  const step = reduced ? STEPS - 1 : autoStep
  const dest = dests.find((d) => d.id === destId)!
  const emitted = lines.slice(0, step)
  const latest = step - 1

  const choose = (id: string) => {
    setDestId(id)
    restart()
  }

  const toTerminal = emitted.filter((l) => !dest.files[l.stream])
  const fileStreams = (Object.keys(dest.files) as Stream[]).filter((s) => dest.files[s])

  return (
    <div className="sts-demo" ref={ref}>
      <div className="sts-top">
        <div className="sts-toggle" role="group" aria-label="Where the output goes">
          {dests.map((d) => (
            <button
              key={d.id}
              type="button"
              className="sts-seg"
              aria-pressed={d.id === destId}
              onClick={() => choose(d.id)}
            >
              {d.command}
            </button>
          ))}
        </div>
        <button type="button" className="sts-btn" onClick={restart} aria-label="Replay the log lines">
          Replay
        </button>
      </div>

      <section className="sts-source" aria-label="Log calls in app.js">
        <header className="sts-head">app.js</header>
        <ol className="sts-calls">
          {lines.map((l, i) => (
            <li
              key={l.level}
              className={`sts-call lvl-${l.level}${i < step ? ' is-sent' : ''}${i === latest ? ' is-latest' : ''}`}
            >
              <span className="sts-code">{l.call}</span>
              <span className={`sts-badge to-${l.stream}`}>{l.stream}</span>
            </li>
          ))}
        </ol>
      </section>

      <div className="sts-lanes">
        {(['stdout', 'stderr'] as Stream[]).map((s) => {
          const file = dest.files[s]
          return (
            <div key={s} className={`sts-lane to-${s}${file ? ' is-file' : ' is-tty'}`}>
              <span className="sts-lane-name">
                {s} <span className="sts-fd">fd {s === 'stdout' ? 1 : 2}</span>
              </span>
              <span className="sts-lane-arrow" aria-hidden="true">
                →
              </span>
              <span className="sts-lane-dest">{file ?? 'terminal'}</span>
              <span className="sts-lane-rule">
                isTTY {file ? 'false → plain text' : 'true → colors'}
              </span>
            </div>
          )
        })}
      </div>

      <div className={`sts-outputs${fileStreams.length ? ' has-file' : ''}`}>
        <section className="sts-term" aria-label="Terminal output">
          <header className="sts-term-head">
            <span className="sts-lights" aria-hidden="true">
              <i />
              <i />
              <i />
            </span>
            terminal
          </header>
          <div className="sts-term-body">
            <div className="sts-prompt">
              <span className="sts-dollar">$</span> <span className="sts-cmd">{dest.command}</span>
            </div>
            {toTerminal.map((l) => (
              <div key={l.level} className={`sts-out lvl-${l.level}`}>
                <span className="sts-prefix">{l.prefix}</span> {l.text}
              </div>
            ))}
          </div>
        </section>

        {fileStreams.map((s) => (
          <section key={s} className="sts-file" aria-label={`Contents of ${dest.files[s]}`}>
            <header className="sts-file-head">
              <span>{dest.files[s]}</span>
              <span className="sts-file-tag">plain text · no escape codes</span>
            </header>
            <div className="sts-file-body">
              {emitted
                .filter((l) => l.stream === s)
                .map((l) => (
                  <div key={l.level} className="sts-out">
                    {l.prefix} {l.text}
                  </div>
                ))}
            </div>
          </section>
        ))}
      </div>

      <div className="sts-note" aria-live="polite">
        {dest.note}
      </div>
      <div className="sts-foot">
        Each stream is checked on its own. <code>FORCE_COLOR=1</code> turns colors on anyway, <code>NO_COLOR</code>{' '}
        turns them off, and the <code>colors</code> option (<code>true</code>, <code>false</code> or{' '}
        <code>'auto'</code>) overrides both.
      </div>
    </div>
  )
}
