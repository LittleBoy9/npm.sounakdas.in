import { useCallback, useEffect, useRef, useState } from 'react'
import ghostbug, { type BugReport } from 'ghostbug'
import './ghostbug-live.css'

/**
 * Live ghostbug demo for the "capture console errors and failed requests" post.
 * The real package runs while the demo is mounted: init() on mount, destroy() on
 * unmount (which restores fetch, XHR, console and window.onerror). A fake
 * checkout produces a failed request, a console.error and an uncaught error;
 * the panel lists what ghostbug captured and shows its toMarkdown() output.
 * Reports stay in memory in this tab. Nothing is sent anywhere.
 */

// Same-origin and nonexistent, so it fails with a 4xx (and the CSP allows it).
const ORDERS_URL = '/__ghostbug-demo/orders'

const OPTIONS = {
  widget: false,
  // Long-task and heap reports would depend on the reader's machine, not on the buttons.
  collectors: { performance: false, memory: false },
} as const

type Row = {
  id: string
  type: BugReport['type']
  title: string
  count: number
  time: string
  breadcrumbs: number
}

function titleOf(report: BugReport): string {
  const p = report.payload
  switch (p.kind) {
    case 'error': {
      // Since ghostbug 0.2.1, payload.message is the bare message (no "Uncaught"
      // or type prefix), so the type is added exactly once here.
      return `${p.name || 'Error'}: ${p.message}`
    }
    case 'console':
      return `console.${p.level}(${p.args.join(', ')})`
    case 'network':
      return `${p.method} ${p.url} → ${p.status || 'failed'}`
    case 'performance':
      return `${p.metric}: ${p.value}ms`
    case 'memory':
      return p.message
  }
}

const typeLabel: Record<BugReport['type'], string> = {
  error: 'error',
  'unhandled-rejection': 'rejection',
  console: 'console',
  network: 'network',
  performance: 'perf',
  memory: 'memory',
}

const toRow = (r: BugReport): Row => ({
  id: r.id,
  type: r.type,
  title: titleOf(r),
  count: r.count,
  time: new Date(r.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit', hour12: false }),
  breadcrumbs: r.breadcrumbs.length,
})

export default function GhostbugLive() {
  const [session, setSession] = useState(0)
  const [rows, setRows] = useState<Row[]>([])
  const [markdown, setMarkdown] = useState('')
  const [email, setEmail] = useState('')
  const [paying, setPaying] = useState(false)
  const [status, setStatus] = useState('')
  const [copied, setCopied] = useState<'' | 'ok' | 'fail'>('')
  const [announce, setAnnounce] = useState('')
  const active = useRef(false)
  const mdRef = useRef<HTMLPreElement>(null)

  // Reads ghostbug's current state. Repeats only bump a report's count (onBug
  // doesn't fire for them), so this also runs after every button.
  const refresh = useCallback(() => {
    if (!active.current) return
    const reports = ghostbug.getReports()
    setRows(reports.map(toRow).reverse())
    setMarkdown(reports.length ? ghostbug.toMarkdown() : '')
  }, [])

  useEffect(() => {
    ghostbug.init(OPTIONS)
    active.current = true
    // Deferred: onBug fires inside the patched console.error/fetch/onerror, which
    // can happen while React is rendering; never set state synchronously there.
    const stop = ghostbug.onBug((report) => {
      window.setTimeout(() => {
        refresh()
        setAnnounce(`Captured: ${titleOf(report)}`)
      }, 0)
    })
    refresh()
    return () => {
      // Runs on unmount (navigating away from the post), on Reset, and in
      // StrictMode's dev-only remount. destroy() restores every patched API and
      // clears listeners, so the next init() starts clean.
      active.current = false
      stop()
      ghostbug.destroy()
    }
  }, [session, refresh])

  const pay = async () => {
    setPaying(true)
    setStatus('')
    try {
      const res = await fetch(ORDERS_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: 1, total: 49 }),
      })
      setStatus(res.ok ? `Order placed (${res.status})` : `Payment failed: server answered ${res.status}`)
    } catch {
      setStatus('Payment failed: network error')
    } finally {
      setPaying(false)
      refresh()
    }
  }

  const logError = () => {
    console.error('Payment failed', { code: 'card_declined' })
    refresh()
  }

  const throwError = () => {
    // A real uncaught TypeError, thrown outside React so window.onerror sees it.
    window.setTimeout(() => {
      const order = JSON.parse('null') as { total: number }
      setStatus(`Total: ${order.total.toFixed(2)}`)
    }, 0)
    window.setTimeout(refresh, 0)
  }

  const reset = () => {
    setRows([])
    setMarkdown('')
    setStatus('')
    setCopied('')
    setAnnounce('ghostbug reset: reports cleared')
    setSession((s) => s + 1)
  }

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(markdown)
      setCopied('ok')
    } catch {
      // Clipboard blocked: select the text so ⌘C / Ctrl+C works.
      const pre = mdRef.current
      if (pre) window.getSelection()?.selectAllChildren(pre)
      setCopied('fail')
    }
    window.setTimeout(() => setCopied(''), 1600)
  }

  return (
    <div className="gb-demo">
      <div className="gb-bar">
        <span className="gb-live">
          <span className="gb-dot" aria-hidden="true" />
          <code>ghostbug.init()</code> is running on this page
        </span>
        <span className="gb-local">Reports stay in this tab. Nothing is sent.</span>
      </div>

      <div className="gb-grid">
        <section className="gb-shop" aria-label="Demo checkout">
          <div className="gb-shop-head">
            <span className="gb-shop-title">Checkout</span>
            <span className="gb-shop-total">$49.00</span>
          </div>
          <label className="gb-field">
            <span>Email</span>
            <input
              id="checkout-email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              autoComplete="off"
            />
          </label>
          <button type="button" className="gb-pay" onClick={pay} disabled={paying}>
            {paying ? 'Paying…' : 'Pay now'}
          </button>
          <p className="gb-status" role="status">
            {status}
          </p>
          <div className="gb-triggers">
            <button type="button" className="gb-trigger" onClick={logError}>
              Log an error
            </button>
            <button type="button" className="gb-trigger" onClick={throwError}>
              Throw
            </button>
          </div>
          <p className="gb-hint">
            Pay now posts to a URL on this site that doesn’t exist, so it fails on purpose.
          </p>
        </section>

        <section className="gb-reports" aria-label="Captured reports">
          <div className="gb-reports-head">
            <span>
              Reports <span className="gb-count">{rows.length}</span>
            </span>
            <button type="button" className="gb-small" onClick={reset}>
              Reset
            </button>
          </div>
          {rows.length === 0 ? (
            <p className="gb-empty">Nothing captured yet. Use the checkout: ghostbug is listening.</p>
          ) : (
            <ul className="gb-list">
              {rows.map((r) => (
                <li key={r.id} className="gb-row" data-type={r.type}>
                  <span className="gb-type">{typeLabel[r.type]}</span>
                  <span className="gb-title">{r.title}</span>
                  <span className="gb-meta">
                    {r.count > 1 && <span className="gb-times">×{r.count}</span>}
                    <span>
                      {r.time} · {r.breadcrumbs} breadcrumb{r.breadcrumbs === 1 ? '' : 's'}
                    </span>
                  </span>
                </li>
              ))}
            </ul>
          )}
        </section>
      </div>

      <section className="gb-md" aria-label="Markdown report">
        <div className="gb-md-head">
          <code>ghostbug.toMarkdown()</code>
          <button type="button" className="gb-small" onClick={copy} disabled={!markdown}>
            {copied === 'ok' ? 'Copied' : copied === 'fail' ? 'Press ⌘C' : 'Copy'}
          </button>
        </div>
        <pre ref={mdRef} className="gb-md-body" tabIndex={0} aria-label="Markdown bug report">
          {markdown || 'The Markdown report appears here once something is captured.'}
        </pre>
      </section>

      <p className="gb-sr" aria-live="polite">
        {announce}
      </p>
    </div>
  )
}
