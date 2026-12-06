import { useEffect, useId, useState } from 'react'
import { Link, useLocation } from 'react-router-dom'
import type { SiteData } from '../types'
import './Header.css'

interface HeaderProps {
  site: SiteData
}

/**
 * Sticky site header. On desktop the links sit inline; on phones they collapse
 * into a menu behind a button, so the bar stays one compact row. The links are
 * always in the DOM (and the prerendered HTML) — only their visibility changes.
 */
export function Header({ site }: HeaderProps) {
  const [open, setOpen] = useState(false)
  const { pathname, hash } = useLocation()
  const menuId = useId()

  // Close on navigation.
  useEffect(() => {
    setOpen(false)
  }, [pathname, hash])

  // Close on Escape.
  useEffect(() => {
    if (!open) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open])

  const close = () => setOpen(false)

  return (
    <header className={`site-header${open ? ' is-open' : ''}`}>
      <div className="header-inner">
        <Link to="/" className="header-logo" onClick={close}>
          <span className="logo-mark">npm</span>
          <span className="logo-text">sounakdas</span>
        </Link>

        <button
          type="button"
          className="header-menu-button"
          aria-expanded={open}
          aria-controls={menuId}
          aria-label={open ? 'Close menu' : 'Open menu'}
          onClick={() => setOpen((o) => !o)}
        >
          <span className="header-menu-icon" aria-hidden="true">
            <span />
            <span />
            <span />
          </span>
        </button>

        <nav id={menuId} className="header-nav" aria-label="Main">
          <Link to="/#packages" className="nav-link" onClick={close}>Packages</Link>
          <Link to="/blog" className="nav-link" onClick={close}>Blog</Link>
          <a href={site.author.website} target="_blank" rel="noopener noreferrer" className="nav-link">
            Portfolio
          </a>
          <a href={site.author.github} target="_blank" rel="noopener noreferrer" className="nav-link">
            GitHub
          </a>
          <a href={site.author.npm} target="_blank" rel="noopener noreferrer" className="nav-link nav-cta">
            npm Profile
          </a>
        </nav>
      </div>
    </header>
  )
}
