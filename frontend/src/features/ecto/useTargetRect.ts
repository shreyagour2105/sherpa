import { useEffect, useState } from 'react'

export interface TargetRect {
  x: number
  y: number
  width: number
  height: number
}

/** Target ids follow the shared dotted kebab-case contract; anything else is ignored. */
const SAFE_TARGET_ID = /^[a-z][a-z0-9-]*(\.[a-z0-9][a-z0-9-]*)*$/

export function findTargetElement(targetId: string | null | undefined): HTMLElement | null {
  if (!targetId || !SAFE_TARGET_ID.test(targetId) || typeof document === 'undefined') return null
  return document.querySelector<HTMLElement>(`[data-sherpa-target="${targetId}"]`)
}

function measure(targetId: string | null): TargetRect | null {
  const el = findTargetElement(targetId)
  if (!el) return null
  const r = el.getBoundingClientRect()
  if (r.width === 0 && r.height === 0) return null
  return { x: r.left, y: r.top, width: r.width, height: r.height }
}

function same(a: TargetRect | null, b: TargetRect | null) {
  if (a === b) return true
  if (!a || !b) return false
  return (
    Math.abs(a.x - b.x) < 0.5 &&
    Math.abs(a.y - b.y) < 0.5 &&
    Math.abs(a.width - b.width) < 0.5 &&
    Math.abs(a.height - b.height) < 0.5
  )
}

/**
 * Tracks the viewport rectangle of `[data-sherpa-target=<id>]`. Polls lightly
 * (the simulator re-renders controls as its mode changes) and re-measures on
 * resize and scroll. Returns null when the target is not in the DOM, e.g. for
 * 3D `scene` targets.
 */
export function useTargetRect(targetId: string | null, intervalMs = 200): TargetRect | null {
  const [rect, setRect] = useState<TargetRect | null>(null)

  useEffect(() => {
    const update = () => {
      const next = measure(targetId)
      setRect((prev) => (same(prev, next) ? prev : next))
    }
    update()
    const timer = window.setInterval(update, intervalMs)
    window.addEventListener('resize', update)
    window.addEventListener('scroll', update, true)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('resize', update)
      window.removeEventListener('scroll', update, true)
    }
  }, [targetId, intervalMs])

  return rect
}

/** Current rectangles of several targets (missing ones are skipped). */
export function measureTargets(ids: readonly string[]): TargetRect[] {
  return ids.map((id) => measure(id)).filter((r): r is TargetRect => r !== null)
}

/**
 * Areas marked data-sherpa-reveal (such as the caption bar) stay undimmed
 * under the spotlight, so the learner can read the step while the control is lit.
 */
export function useRevealRects(active: boolean, intervalMs = 250): TargetRect[] {
  const [rects, setRects] = useState<TargetRect[]>([])
  useEffect(() => {
    if (!active || typeof document === 'undefined') return
    const update = () => {
      const next: TargetRect[] = []
      document.querySelectorAll<HTMLElement>('[data-sherpa-reveal]').forEach((el) => {
        const r = el.getBoundingClientRect()
        if (r.width > 0 && r.height > 0) next.push({ x: r.left, y: r.top, width: r.width, height: r.height })
      })
      setRects((prev) => (prev.length === next.length && prev.every((p, i) => same(p, next[i])) ? prev : next))
    }
    update()
    const timer = window.setInterval(update, intervalMs)
    window.addEventListener('resize', update)
    return () => {
      window.clearInterval(timer)
      window.removeEventListener('resize', update)
    }
  }, [active, intervalMs])
  return active ? rects : []
}
