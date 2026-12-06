import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import {
  MotionBar,
  MotionLine,
  MotionPie,
  formatCompact,
  type BarDataPoint,
  type LineSeries,
  type PieDataPoint,
  type ThemeName,
} from 'motionchart'
import { usePrefersReducedMotion } from '../demo-kit/hooks'
import './motionchart-gallery.css'

/**
 * Live motionchart demo for the "animated charts in React" post: the real
 * MotionBar, MotionLine and MotionPie with the post's data, a theme switcher
 * using built-in themes, and a Replay button that remounts the chart so its
 * entrance animation runs again. Charts use `responsive` to fill the column.
 */

const revenue: BarDataPoint[] = [
  { label: 'Jan', value: 42 },
  { label: 'Feb', value: 68 },
  { label: 'Mar', value: 55 },
  { label: 'Apr', value: 91 },
  { label: 'May', value: 73 },
]

const traffic: LineSeries[] = [
  {
    label: 'Visitors',
    data: [
      { x: 'Mon', y: 1200 },
      { x: 'Tue', y: 1850 },
      { x: 'Wed', y: null },
      { x: 'Thu', y: 2100 },
      { x: 'Fri', y: 2600 },
    ],
  },
  {
    label: 'Sign-ups',
    data: [
      { x: 'Mon', y: 300 },
      { x: 'Tue', y: 420 },
      { x: 'Wed', y: 380 },
      { x: 'Thu', y: 510 },
      { x: 'Fri', y: 640 },
    ],
  },
]

const sources: PieDataPoint[] = [
  { label: 'Direct', value: 42 },
  { label: 'Organic', value: 28 },
  { label: 'Referral', value: 18 },
  { label: 'Social', value: 12 },
]

// Created once: a new formatter each render would be a new prop every render.
const compact = formatCompact({ locale: 'en-US' })

type ChartKind = 'bar' | 'line' | 'donut'

const charts: { id: ChartKind; label: string; component: string }[] = [
  { id: 'bar', label: 'Bar', component: 'MotionBar' },
  { id: 'line', label: 'Line', component: 'MotionLine' },
  { id: 'donut', label: 'Donut', component: 'MotionPie' },
]

const themes: { id: ThemeName; swatch: [string, string] }[] = [
  { id: 'arctic', swatch: ['#f8fafc', '#3b82f6'] },
  { id: 'midnight', swatch: ['#0f172a', '#8b5cf6'] },
  { id: 'ocean', swatch: ['#0c1929', '#06b6d4'] },
  { id: 'sunset', swatch: ['#1a0f1e', '#f97316'] },
  { id: 'forest', swatch: ['#0a1a0f', '#22c55e'] },
]

const snippets: Record<ChartKind, (theme: string) => string> = {
  bar: (t) => `<MotionBar data={revenue} theme="${t}" showValues responsive />`,
  line: (t) => `<MotionLine data={traffic} theme="${t}" curve="smooth" showArea responsive />`,
  donut: (t) => `<MotionPie data={sources} theme="${t}" innerRadius={0.6} responsive />`,
}

export default function MotionchartGallery() {
  const reduced = usePrefersReducedMotion()
  const [kind, setKind] = useState<ChartKind>('bar')
  const [theme, setTheme] = useState<ThemeName>('arctic')
  const [run, setRun] = useState(0)
  const [width, setWidth] = useState(0)
  const rootRef = useRef<HTMLDivElement>(null)
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([])

  useEffect(() => {
    const el = rootRef.current
    if (!el || typeof ResizeObserver === 'undefined') return
    const ro = new ResizeObserver(() => setWidth(el.clientWidth))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const narrow = width > 0 && width < 480
  // Stable objects, so a re-render doesn't hand the charts new props.
  const animation = useMemo(() => (reduced ? { disabled: true } : undefined), [reduced])
  const responsive = useMemo(() => ({ enabled: true, aspectRatio: narrow ? 4 / 3 : 16 / 9 }), [narrow])

  // Roving focus for the tablist: arrow keys move between chart types.
  const onTabKey = (event: KeyboardEvent<HTMLButtonElement>, index: number) => {
    const delta = event.key === 'ArrowRight' ? 1 : event.key === 'ArrowLeft' ? -1 : 0
    if (!delta) return
    event.preventDefault()
    const next = (index + delta + charts.length) % charts.length
    setKind(charts[next].id)
    tabRefs.current[next]?.focus()
  }

  const chartKey = `${kind}-${theme}-${run}`

  return (
    <div className="mc-demo" ref={rootRef}>
      <div className="mc-toolbar">
        <div className="mc-tabs" role="tablist" aria-label="Chart type">
          {charts.map((c, i) => (
            <button
              key={c.id}
              ref={(el) => {
                tabRefs.current[i] = el
              }}
              type="button"
              role="tab"
              id={`mc-tab-${c.id}`}
              aria-selected={kind === c.id}
              aria-controls="mc-panel"
              tabIndex={kind === c.id ? 0 : -1}
              className="mc-tab"
              onClick={() => setKind(c.id)}
              onKeyDown={(e) => onTabKey(e, i)}
            >
              {c.label}
            </button>
          ))}
        </div>
        <button type="button" className="mc-replay" onClick={() => setRun((r) => r + 1)}>
          ▶ Replay
        </button>
      </div>

      <div className="mc-themes" role="group" aria-label="Theme">
        <span className="mc-themes-label">theme</span>
        {themes.map((t) => (
          <button
            key={t.id}
            type="button"
            className="mc-theme"
            aria-pressed={theme === t.id}
            onClick={() => setTheme(t.id)}
          >
            <span
              className="mc-theme-swatch"
              aria-hidden="true"
              style={{ background: `linear-gradient(135deg, ${t.swatch[0]} 50%, ${t.swatch[1]} 50%)` }}
            />
            {t.id}
          </button>
        ))}
      </div>

      <div className="mc-panel" id="mc-panel" role="tabpanel" aria-labelledby={`mc-tab-${kind}`}>
        {width > 0 && (
          <div className="mc-chart" key={chartKey}>
            {kind === 'bar' && (
              <MotionBar
                data={revenue}
                theme={theme}
                showValues
                yAxisLabel={narrow ? undefined : 'Revenue ($k)'}
                responsive={responsive}
                animation={animation}
                ariaLabel="Monthly revenue, January to May, in thousands of dollars"
              />
            )}
            {kind === 'line' && (
              <MotionLine
                data={traffic}
                theme={theme}
                curve="smooth"
                showArea
                drawSpeed={1.2}
                yTickFormat={compact}
                responsive={responsive}
                animation={animation}
                ariaLabel="Visitors and sign-ups, Monday to Friday, with no visitor data for Wednesday"
              />
            )}
            {kind === 'donut' && (
              <MotionPie
                data={sources}
                theme={theme}
                innerRadius={0.6}
                padAngle={2}
                cornerRadius={4}
                centerLabel="12.4k"
                centerSubLabel="sessions"
                legend={{ position: narrow ? 'bottom' : 'right' }}
                responsive={responsive}
                animation={animation}
                ariaLabel="Traffic sources: Direct 42%, Organic 28%, Referral 18%, Social 12%"
              />
            )}
          </div>
        )}
      </div>

      <code className="mc-code">{snippets[kind](theme)}</code>
    </div>
  )
}
