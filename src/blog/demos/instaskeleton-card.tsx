import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { InstaSkeleton, type SkeletonNode } from 'instaskeleton'
import 'instaskeleton/styles.css'
import './instaskeleton-card.css'

/**
 * Live instaskeleton demo for the "skeleton loader without separate components"
 * post: the profile card from the article wrapped in the real <InstaSkeleton>.
 * Toggle loading, and switch between the skeleton inferred from the JSX and the
 * explicit schema from the post (with its calc(100% - 76px) text column).
 *
 * Class names use the `iskd-` prefix because the package itself owns `isk-`.
 */

type User = { name: string; bio: string; avatarUrl: string }

// Self-contained avatar (data: URI, no network request).
const avatarSvg =
  `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64">` +
  `<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">` +
  `<stop offset="0" stop-color="#8b5cf6"/><stop offset="1" stop-color="#ec4899"/></linearGradient></defs>` +
  `<rect width="64" height="64" fill="url(#g)"/>` +
  `<text x="32" y="41" font-family="Arial,sans-serif" font-size="24" font-weight="700" fill="#fff" text-anchor="middle">AK</text>` +
  `</svg>`

const demoUser: User = {
  name: 'Ada Kowalski',
  bio: 'Frontend engineer. Writes about React, CSS and loading states.',
  avatarUrl: `data:image/svg+xml;charset=utf-8,${encodeURIComponent(avatarSvg)}`,
}

// The schema from the post, unchanged.
const profileSchema: SkeletonNode[] = [
  {
    type: 'group',
    direction: 'row',
    align: 'center',
    gap: '0.75rem',
    children: [
      { type: 'circle', width: 64, height: 64 },
      {
        type: 'group',
        width: 'calc(100% - 76px)',
        children: [
          { type: 'line', width: '40%' },
          { type: 'line', width: '85%' },
        ],
      },
    ],
  },
  { type: 'rect', width: '6rem', height: '2.5rem', radius: '0.5rem' },
]

type Mode = 'infer' | 'schema'

const FETCH_MS = 1600

function describeShapes(root: HTMLElement | null): string {
  if (!root) return ''
  const count = (cls: string) => root.querySelectorAll(`.isk-node.${cls}`).length
  const parts: string[] = []
  const circles = count('isk-circle')
  const lines = count('isk-line')
  const rects = count('isk-rect')
  if (circles) parts.push(`${circles} circle${circles > 1 ? 's' : ''}`)
  if (lines) parts.push(`${lines} line${lines > 1 ? 's' : ''}`)
  if (rects) parts.push(`${rects} block${rects > 1 ? 's' : ''}`)
  return parts.join(' · ')
}

export default function InstaskeletonCard() {
  const [loading, setLoading] = useState(true)
  const [mode, setMode] = useState<Mode>('infer')
  const [fetching, setFetching] = useState(false)
  const [shapes, setShapes] = useState('')
  const previewRef = useRef<HTMLDivElement>(null)
  const timer = useRef<number | undefined>(undefined)

  useEffect(() => () => window.clearTimeout(timer.current), [])

  // Read back what InstaSkeleton actually rendered, so the summary is never made up.
  useLayoutEffect(() => {
    setShapes(loading ? describeShapes(previewRef.current) : '')
  }, [loading, mode])

  const simulateFetch = () => {
    window.clearTimeout(timer.current)
    setLoading(true)
    setFetching(true)
    timer.current = window.setTimeout(() => {
      setLoading(false)
      setFetching(false)
    }, FETCH_MS)
  }

  const toggleLoading = () => {
    window.clearTimeout(timer.current)
    setFetching(false)
    setLoading((l) => !l)
  }

  // `user` is undefined while loading, exactly like a real fetch.
  const user = loading ? undefined : demoUser
  const schema = mode === 'schema' ? profileSchema : undefined

  return (
    <div className="iskd-demo">
      <div className="iskd-controls">
        <button
          type="button"
          className={`iskd-switch${loading ? ' is-on' : ''}`}
          role="switch"
          aria-checked={loading}
          onClick={toggleLoading}
        >
          <span className="iskd-switch-track" aria-hidden="true">
            <span className="iskd-switch-thumb" />
          </span>
          <span>loading</span>
        </button>

        <div className="iskd-segment" role="group" aria-label="Skeleton source">
          <button type="button" aria-pressed={mode === 'infer'} onClick={() => setMode('infer')}>
            Inferred from JSX
          </button>
          <button type="button" aria-pressed={mode === 'schema'} onClick={() => setMode('schema')}>
            Explicit schema
          </button>
        </div>

        <button type="button" className="iskd-fetch" onClick={simulateFetch} aria-busy={fetching}>
          {fetching ? 'Fetching…' : '↻ Simulate fetch'}
        </button>
      </div>

      <code className="iskd-code" aria-label="Current props">
        {'<InstaSkeleton loading={'}
        <span className="iskd-code-val">{String(loading)}</span>
        {'}'}
        {mode === 'schema' && (
          <>
            {' schema={'}
            <span className="iskd-code-val">profileSchema</span>
            {'}'}
          </>
        )}
        {'>'}
      </code>

      <div className="iskd-preview" ref={previewRef}>
        <InstaSkeleton loading={loading} schema={schema}>
          <article className="iskd-card">
            <img className="iskd-avatar" src={user?.avatarUrl} alt="" width={64} height={64} />
            <h3 className="iskd-name">{user?.name}</h3>
            <p className="iskd-bio">{user?.bio}</p>
            <button type="button" className="iskd-follow">Follow</button>
          </article>
        </InstaSkeleton>
      </div>

      <div className="iskd-note">
        <span className={`iskd-badge${loading ? ' is-loading' : ''}`}>{loading ? 'skeleton' : 'loaded'}</span>
        {loading ? (
          <>
            <span className="iskd-shapes">{shapes}</span>
            <span className="iskd-explain">
              {mode === 'infer'
                ? 'img → full-width 8rem block, empty h3 and p → 70% lines, button → 2.5rem block. Fixed shapes, not your CSS.'
                : '64px circle beside a calc(100% - 76px) text column, then a 6rem button. Matches the card.'}
            </span>
          </>
        ) : (
          <span className="iskd-explain">Your children render untouched. No second “skeleton version” of the card.</span>
        )}
      </div>
    </div>
  )
}
