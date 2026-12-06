import { useEffect, useState, type RefObject } from 'react'

/**
 * Shared hooks for blog demos and diagrams (src/blog/demos/*.tsx).
 * Kept outside demos/ so the demo loader doesn't treat this file as a demo.
 */

/** True when the user asked the OS for reduced motion. Diagrams then show their final state. */
export function usePrefersReducedMotion(): boolean {
  const [reduced, setReduced] = useState(
    () => typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches
  )
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-reduced-motion: reduce)')
    if (!mq) return
    const onChange = () => setReduced(mq.matches)
    mq.addEventListener('change', onChange)
    return () => mq.removeEventListener('change', onChange)
  }, [])
  return reduced
}

/**
 * Becomes true the first time the element is at least `threshold` visible, and
 * stays true. Use it to start an animation when a diagram scrolls into view.
 */
export function useInViewOnce(ref: RefObject<Element | null>, threshold = 0.4): boolean {
  const [seen, setSeen] = useState(false)
  useEffect(() => {
    const el = ref.current
    if (!el || seen) return
    if (typeof IntersectionObserver === 'undefined') {
      setSeen(true)
      return
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((e) => e.isIntersecting)) {
          setSeen(true)
          observer.disconnect()
        }
      },
      { threshold }
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [ref, threshold, seen])
  return seen
}

/**
 * Steps through 0 … count-1 every `intervalMs` once `active` is true, then stops
 * on the last step (or loops). With reduced motion it jumps straight to the end.
 * Returns the current step and a `restart` function for a Replay button.
 */
export function useStepper(
  count: number,
  { active, intervalMs = 900, loop = false }: { active: boolean; intervalMs?: number; loop?: boolean }
): { step: number; restart: () => void } {
  const reduced = usePrefersReducedMotion()
  const [step, setStep] = useState(0)
  const [run, setRun] = useState(0)

  useEffect(() => {
    if (!active) return
    if (reduced) {
      setStep(count - 1)
      return
    }
    setStep(0)
    let current = 0
    const id = window.setInterval(() => {
      current += 1
      if (current >= count) {
        if (loop) current = 0
        else {
          window.clearInterval(id)
          return
        }
      }
      setStep(current)
    }, intervalMs)
    return () => window.clearInterval(id)
  }, [active, reduced, count, intervalMs, loop, run])

  return { step, restart: () => setRun((r) => r + 1) }
}
