import { useMemo, useState } from 'react'
import { createFuzzySearch } from 'quickfuzz'
import './quickfuzz-search.css'

/**
 * Live quickfuzz demo for the "fuzzy search for an autocomplete" post: the same
 * command list as the article, searched on every keystroke with the real
 * package, with matched characters highlighted.
 */

const commands = [
  { id: 'file.new', title: 'New File', category: 'File' },
  { id: 'file.open', title: 'Open File…', category: 'File' },
  { id: 'file.save', title: 'Save', category: 'File' },
  { id: 'file.saveAs', title: 'Save As…', category: 'File' },
  { id: 'view.sidebar', title: 'Toggle Sidebar', category: 'View' },
  { id: 'view.theme', title: 'Change Color Theme', category: 'Preferences' },
  { id: 'git.commit', title: 'Git: Commit', category: 'Source Control' },
  { id: 'git.push', title: 'Git: Push', category: 'Source Control' },
  { id: 'settings.open', title: 'Open Settings', category: 'Preferences' },
  { id: 'term.new', title: 'New Terminal', category: 'Terminal' },
]

const suggestions = ['opn', 'tgsb', 'comit', 'nw', 'fiel']

function Highlighted({ text, indices }: { text: string; indices: number[] }) {
  const hit = new Set(indices)
  return (
    <>
      {Array.from(text).map((ch, i) =>
        hit.has(i) ? <mark key={i}>{ch}</mark> : <span key={i}>{ch}</span>
      )}
    </>
  )
}

export default function QuickfuzzSearch() {
  const [query, setQuery] = useState('opn')
  const [threshold, setThreshold] = useState(5)

  const search = useMemo(
    () => createFuzzySearch(commands, { key: 'title', threshold, maxResults: 6 }),
    [threshold]
  )
  const results = query ? search.search(query) : []

  return (
    <div className="qf-demo">
      <label className="qf-input-wrap">
        <span className="qf-icon" aria-hidden="true">⌕</span>
        <input
          className="qf-input"
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder="Type a command…"
          aria-label="Search commands"
          spellCheck={false}
          autoComplete="off"
        />
        <kbd className="qf-kbd">{results.length} match{results.length === 1 ? '' : 'es'}</kbd>
      </label>

      <ul className="qf-results" role="listbox" aria-label="Matching commands">
        {results.map((r, i) => (
          <li key={r.item.id} className={`qf-result${i === 0 ? ' is-top' : ''}`} role="option" aria-selected={i === 0}>
            <span className="qf-title">
              <Highlighted text={r.item.title} indices={r.matches} />
            </span>
            <span className="qf-category">{r.item.category}</span>
            <span className="qf-score" title="quickfuzz score (0–1)">
              <span className="qf-score-bar" style={{ width: `${Math.round(r.score * 100)}%` }} />
              <span className="qf-score-num">{r.score.toFixed(2)}</span>
            </span>
          </li>
        ))}
        {query && results.length === 0 && (
          <li className="qf-empty">
            No match. quickfuzz needs the letters <strong>in order</strong> — try “file” instead of “fiel”.
          </li>
        )}
      </ul>

      <div className="qf-controls">
        <div className="qf-chips" aria-label="Try a query">
          {suggestions.map((s) => (
            <button key={s} type="button" className={`qf-chip${s === query ? ' is-active' : ''}`} onClick={() => setQuery(s)}>
              {s}
            </button>
          ))}
        </div>
        <label className="qf-threshold">
          <span>threshold</span>
          <input
            type="range"
            min={1}
            max={10}
            value={threshold}
            onChange={(e) => setThreshold(Number(e.target.value))}
          />
          <output>{threshold}</output>
        </label>
      </div>
    </div>
  )
}
