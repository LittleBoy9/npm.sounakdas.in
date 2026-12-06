import { createElement, type ComponentType } from 'react'
import { createRoot, type Root } from 'react-dom/client'

/**
 * Progressive enhancement for a rendered post body (see scripts/lib/markdown.js
 * for the markup). The prerendered HTML is complete without any of this:
 *   - code-copy buttons start working
 *   - terminals type themselves out when scrolled into view, with a Replay button
 *   - ```demo blocks mount their React component (src/blog/demos/<name>.tsx),
 *     loaded only when the block approaches the viewport
 * Returns a cleanup function that undoes everything (observers, React roots).
 */

// Each demo is its own chunk, fetched on demand.
const demoModules = import.meta.glob<{ default: ComponentType }>('./demos/*.tsx')

const prefersReducedMotion = () =>
  typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches

export function enhancePost(container: HTMLElement): () => void {
  const cleanups: Array<() => void> = []

  cleanups.push(setupCopyButtons(container))
  container.querySelectorAll<HTMLElement>('[data-terminal]').forEach((el) => cleanups.push(setupTerminal(el)))
  cleanups.push(setupDemos(container))

  return () => cleanups.forEach((fn) => fn())
}

// ─── Copy buttons ────────────────────────────────────────────

function setupCopyButtons(container: HTMLElement): () => void {
  const onClick = async (event: MouseEvent) => {
    const button = (event.target as HTMLElement).closest<HTMLButtonElement>('.code-copy')
    if (!button || !container.contains(button)) return
    const text =
      button.dataset.copy ??
      button.closest('.code-block')?.querySelector('pre')?.innerText ??
      ''
    try {
      await navigator.clipboard.writeText(text.replace(/\n$/, ''))
      flash(button, 'Copied')
    } catch {
      flash(button, 'Press ⌘C')
    }
  }
  container.addEventListener('click', onClick)
  return () => container.removeEventListener('click', onClick)
}

function flash(button: HTMLButtonElement, label: string) {
  const original = button.dataset.label ?? button.textContent ?? 'Copy'
  button.dataset.label = original
  button.textContent = label
  button.classList.add('is-done')
  window.setTimeout(() => {
    button.textContent = original
    button.classList.remove('is-done')
  }, 1600)
}

// ─── Terminals ───────────────────────────────────────────────

const TYPE_MS_PER_CHAR = 28
const MAX_TYPE_MS = 1400
const AFTER_COMMAND_MS = 380
const PER_OUTPUT_LINE_MS = 42

function setupTerminal(figure: HTMLElement): () => void {
  if (prefersReducedMotion() || typeof IntersectionObserver === 'undefined') return () => {}

  // Schedule every line: commands type out, output lines follow one after another.
  let t = 0
  figure.querySelectorAll<HTMLElement>('.t-line').forEach((line) => {
    line.style.setProperty('--delay', `${t}ms`)
    if (line.classList.contains('t-cmd')) {
      const typed = line.querySelector<HTMLElement>('.t-typed')
      const chars = Number(typed?.style.getPropertyValue('--chars')) || 0
      const duration = Math.min(chars * TYPE_MS_PER_CHAR, MAX_TYPE_MS)
      line.style.setProperty('--type', `${duration}ms`)
      t += duration + AFTER_COMMAND_MS
    } else {
      t += PER_OUTPUT_LINE_MS
    }
  })

  const play = () => {
    figure.classList.remove('is-playing')
    void figure.offsetWidth // restart CSS animations
    figure.classList.add('is-playing')
  }

  const replay = figure.querySelector<HTMLButtonElement>('.terminal-replay')
  if (replay) {
    replay.hidden = false
    replay.addEventListener('click', play)
  }

  figure.classList.add('is-armed')
  const observer = new IntersectionObserver(
    (entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        observer.disconnect()
        play()
      }
    },
    { threshold: 0.35 }
  )
  observer.observe(figure)

  return () => {
    observer.disconnect()
    replay?.removeEventListener('click', play)
    figure.classList.remove('is-armed', 'is-playing')
  }
}

// ─── Demos ───────────────────────────────────────────────────

function setupDemos(container: HTMLElement): () => void {
  const figures = Array.from(container.querySelectorAll<HTMLElement>('[data-demo]'))
  if (figures.length === 0) return () => {}

  const roots: Root[] = []
  let disposed = false

  const mount = async (figure: HTMLElement) => {
    const load = demoModules[`./demos/${figure.dataset.demo}.tsx`]
    const stage = figure.querySelector<HTMLElement>('.post-demo-stage')
    if (!load || !stage) return
    try {
      const { default: Demo } = await load()
      if (disposed) return
      const root = createRoot(stage)
      root.render(createElement(Demo))
      roots.push(root)
      figure.classList.add('is-live')
    } catch (error) {
      // Leave the fallback text in place; the post still reads fine.
      console.error(`[blog] demo "${figure.dataset.demo}" failed to load`, error)
    }
  }

  if (typeof IntersectionObserver === 'undefined') {
    figures.forEach(mount)
  } else {
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue
          observer.unobserve(entry.target)
          void mount(entry.target as HTMLElement)
        }
      },
      { rootMargin: '400px 0px' }
    )
    figures.forEach((f) => observer.observe(f))
    roots.push({ unmount: () => observer.disconnect() } as Root)
  }

  return () => {
    disposed = true
    // Deferred: this runs during the post page's own unmount, and React refuses to
    // unmount another root synchronously in the middle of a commit.
    const pending = roots.splice(0)
    window.setTimeout(() => pending.forEach((r) => r.unmount()), 0)
  }
}
