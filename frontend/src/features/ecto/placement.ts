import type { TargetRect } from './useTargetRect'

export const BUBBLE_WIDTH = 260
const SPOT_PADDING = 6
export const BUBBLE_HEIGHT = 52
const GAP = 12

/**
 * Picks the first spot (below, right, above, left) that stays on screen and
 * covers neither the target nor any other control the step needs.
 */
export function placeBubble(rect: TargetRect, avoid: TargetRect[], viewport: { width: number; height: number }) {
  const pad = SPOT_PADDING + 4
  const clampX = (x: number) => Math.max(8, Math.min(x, viewport.width - BUBBLE_WIDTH - 8))
  // A large target (the 3D viewport) has room inside: tuck the bubble into its top-left corner.
  if (rect.width * rect.height > viewport.width * viewport.height * 0.2) {
    return { x: rect.x + 12, y: rect.y + 12, width: BUBBLE_WIDTH, height: BUBBLE_HEIGHT }
  }
  const below = rect.y + rect.height + pad + 24
  const above = rect.y - pad - BUBBLE_HEIGHT - GAP
  const midY = rect.y + rect.height / 2 - BUBBLE_HEIGHT / 2
  const box = (x: number, y: number): TargetRect => ({ x, y, width: BUBBLE_WIDTH, height: BUBBLE_HEIGHT })
  // Nearest first: directly below/right/above/left, then sliding along those rows.
  const candidates: TargetRect[] = [
    box(clampX(rect.x), below),
    box(rect.x + rect.width + pad + GAP, midY),
    box(clampX(rect.x), above),
    box(rect.x - pad - GAP - BUBBLE_WIDTH, midY),
  ]
  for (const step of [1, 2, 3, 4]) {
    const dx = step * (BUBBLE_WIDTH / 2 + GAP)
    candidates.push(box(clampX(rect.x + dx), below), box(clampX(rect.x - dx), below))
    candidates.push(box(clampX(rect.x + dx), above), box(clampX(rect.x - dx), above))
  }
  for (const dy of [1, 2]) candidates.push(box(clampX(rect.x), below + dy * (BUBBLE_HEIGHT + GAP)))
  // Large regions (the 3D viewport) are drawing surfaces, not buttons: a bubble over
  // a corner of them is acceptable, a bubble over a control is not.
  const maxArea = viewport.width * viewport.height * 0.2
  const blocked = [rect, ...avoid.filter((r) => r.width * r.height < maxArea)].map((r) => ({
    x: r.x - pad,
    y: r.y - pad,
    width: r.width + pad * 2,
    height: r.height + pad * 2,
  }))
  const onScreen = (c: TargetRect) => c.x >= 4 && c.y >= 4 && c.x + c.width <= viewport.width - 4 && c.y + c.height <= viewport.height - 4
  const overlapArea = (c: TargetRect) =>
    blocked.reduce((sum, b) => {
      const w = Math.min(c.x + c.width, b.x + b.width) - Math.max(c.x, b.x)
      const h = Math.min(c.y + c.height, b.y + b.height) - Math.max(c.y, b.y)
      return sum + (w > 0 && h > 0 ? w * h : 0)
    }, 0)
  const visible = candidates.filter(onScreen)
  const clear = visible.find((c) => overlapArea(c) === 0)
  if (clear) return clear
  // Nothing is fully clear: cover as little as possible.
  return [...(visible.length ? visible : candidates)].sort((a, b) => overlapArea(a) - overlapArea(b))[0]
}

