import { useRef, useState } from 'react'
import { useInViewOnce, usePrefersReducedMotion, useStepper } from '../demo-kit/hooks'
import './changelog-flow.css'

/**
 * "How it works" diagram for the changelog-from-commits post: the post's messy
 * test history (git log order, newest first) is processed one commit at a time
 * into the 1.1.0 section it really produced — PR link, skipped wip commit,
 * stripped gitmoji, cancelled revert pair, breaking change listed twice.
 */

type Segment = { text: string; kind?: 'emoji' | 'pr' | 'bang' }

type Commit = {
  id: string
  subject: Segment[]
  footer?: string
  /** Step at which the commit is processed. */
  step: number
  status: string
  tone: 'feat' | 'fix' | 'skip' | 'drop' | 'break'
}

const commits: Commit[] = [
  {
    id: 'api',
    subject: [{ text: 'feat(api)' }, { text: '!', kind: 'bang' }, { text: ': drop Node 16 support' }],
    footer: 'BREAKING CHANGE: Node 18 or newer is now required.',
    step: 6,
    status: 'Breaking + Features',
    tone: 'break',
  },
  { id: 'revert', subject: [{ text: 'Revert "feat: experimental cache"' }], step: 5, status: 'dropped', tone: 'drop' },
  {
    id: 'cli',
    subject: [{ text: '✨ ', kind: 'emoji' }, { text: 'feat(cli): add --tag-prefix flag' }],
    step: 4,
    status: 'Features',
    tone: 'feat',
  },
  { id: 'cache', subject: [{ text: 'feat: experimental cache' }], step: 5, status: 'dropped', tone: 'drop' },
  { id: 'wip', subject: [{ text: 'wip stuff' }], step: 3, status: 'skipped', tone: 'skip' },
  { id: 'parser', subject: [{ text: 'fix(parser): handle empty commit body' }], step: 2, status: 'Bug Fixes', tone: 'fix' },
  {
    id: 'auth',
    subject: [{ text: 'feat(auth): add OAuth login ' }, { text: '(#12)', kind: 'pr' }],
    step: 1,
    status: 'Features',
    tone: 'feat',
  },
]

type Entry = { scope: string; text: string; link: string; linkKind: 'pr' | 'commit'; step: number }
type Section = { id: string; title: string; entries: Entry[] }

// The real output from the post, in its order.
const sections: Section[] = [
  {
    id: 'breaking',
    title: '⚠ BREAKING CHANGES',
    entries: [{ scope: 'api', text: 'Node 18 or newer is now required.', link: 'c885753', linkKind: 'commit', step: 6 }],
  },
  {
    id: 'features',
    title: 'Features',
    entries: [
      { scope: 'api', text: 'drop Node 16 support', link: 'c885753', linkKind: 'commit', step: 6 },
      { scope: 'cli', text: 'add --tag-prefix flag', link: '2b18ac6', linkKind: 'commit', step: 4 },
      { scope: 'auth', text: 'add OAuth login', link: '#12', linkKind: 'pr', step: 1 },
    ],
  },
  {
    id: 'fixes',
    title: 'Bug Fixes',
    entries: [{ scope: 'parser', text: 'handle empty commit body', link: '20019cb', linkKind: 'commit', step: 2 }],
  },
]

const steps: Array<{ label: string; active: string[] }> = [
  { label: 'git log v1.0.0..HEAD — seven commits since the last tag, newest first.', active: [] },
  { label: '(#12) in the subject becomes a pull-request link.', active: ['auth'] },
  { label: 'No PR number here, so the entry links to the commit instead.', active: ['parser'] },
  { label: '“wip stuff” isn’t a Conventional Commit, so it is skipped.', active: ['wip'] },
  { label: 'The ✨ gitmoji is stripped before parsing, so it still lands under Features.', active: ['cli'] },
  { label: 'A commit and its revert in the same range never shipped: both are dropped.', active: ['cache', 'revert'] },
  {
    label: 'feat! with a BREAKING CHANGE footer is listed twice: the footer text under ⚠ BREAKING CHANGES, the subject under Features.',
    active: ['api'],
  },
  { label: 'Done: 5 entries from 4 commits. wip skipped, revert pair dropped.', active: [] },
]

const LAST = steps.length - 1

export default function ChangelogFlow() {
  const ref = useRef<HTMLDivElement>(null)
  const inView = useInViewOnce(ref, 0.35)
  const reduced = usePrefersReducedMotion()
  const { step: autoStep, restart } = useStepper(steps.length, { active: inView, intervalMs: 2100 })
  const [manual, setManual] = useState<number | null>(null)

  const step = manual ?? (reduced ? LAST : autoStep)
  const active = new Set(steps[step].active)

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
    <div className="clf-demo" ref={ref}>
      <div className="clf-panels">
        <section className="clf-panel clf-log" aria-label="Commits since the last tag">
          <header className="clf-panel-head">
            <span className="clf-dot" aria-hidden="true" />
            <span className="clf-mono">git log v1.0.0..HEAD</span>
          </header>
          <ol className="clf-commits">
            {commits.map((c) => {
              const done = step >= c.step
              const isActive = active.has(c.id)
              return (
                <li
                  key={c.id}
                  className={`clf-commit tone-${c.tone}${done ? ' is-done' : ''}${isActive ? ' is-active' : ''}`}
                >
                  <span className="clf-node" aria-hidden="true" />
                  <span className="clf-msg">
                    <span className="clf-subject">
                      {c.subject.map((s, i) => (
                        <span key={i} className={s.kind ? `clf-seg-${s.kind}` : undefined}>
                          {s.text}
                        </span>
                      ))}
                    </span>
                    {c.footer && <span className="clf-footer">{c.footer}</span>}
                  </span>
                  <span className="clf-status">{done ? c.status : ''}</span>
                </li>
              )
            })}
          </ol>
        </section>

        <div className="clf-arrow" aria-hidden="true">
          <svg viewBox="0 0 24 24" width="24" height="24">
            <path d="M4 12h14m-5-5 5 5-5 5" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </div>

        <section className="clf-panel clf-out" aria-label="Generated CHANGELOG.md section">
          <header className="clf-panel-head">
            <span className="clf-dot" aria-hidden="true" />
            <span className="clf-mono">CHANGELOG.md</span>
          </header>
          <div className="clf-doc">
            <div className="clf-h2">
              <span className="clf-link">1.1.0</span> <span className="clf-date">(2026-12-06)</span>
            </div>
            {sections.map((sec) => {
              const shown = sec.entries.some((e) => step >= e.step)
              return (
                <div key={sec.id} className={`clf-section sec-${sec.id}${shown ? ' is-shown' : ''}`}>
                  <div className="clf-collapse">
                    <div className="clf-h3">{sec.title}</div>
                  </div>
                  <ul className="clf-entries">
                    {sec.entries.map((e) => {
                      const on = step >= e.step
                      return (
                        <li
                          key={e.scope + e.text}
                          className={`clf-entry${on ? ' is-shown' : ''}${on && e.step === step ? ' is-new' : ''}`}
                        >
                          <div className="clf-collapse">
                            <span className="clf-entry-text">
                              <strong>{e.scope}:</strong> {e.text}{' '}
                              <span className={`clf-link clf-ref ref-${e.linkKind}`}>({e.link})</span>
                            </span>
                          </div>
                        </li>
                      )
                    })}
                  </ul>
                </div>
              )
            })}
            {step === 0 && <div className="clf-empty">Waiting for commits…</div>}
          </div>
        </section>
      </div>

      <div className="clf-footer-bar">
        <div className="clf-label" aria-live="polite">
          <span className="clf-count">
            {step + 1}/{steps.length}
          </span>
          {steps[step].label}
        </div>
        <div className="clf-controls">
          <button type="button" className="clf-btn" onClick={next} aria-label="Next step">
            Step
          </button>
          <button type="button" className="clf-btn" onClick={replay} aria-label="Replay from the start">
            Replay
          </button>
        </div>
      </div>
    </div>
  )
}
