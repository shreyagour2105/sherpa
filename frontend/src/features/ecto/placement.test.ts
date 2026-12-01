import { describe, expect, it } from 'vitest'
import { placeBubble } from './placement'

const viewport = { width: 1440, height: 900 }
const overlap = (a: { x: number; y: number; width: number; height: number }, b: typeof a) =>
  a.x < b.x + b.width && a.x + a.width > b.x && a.y < b.y + b.height && a.y + a.height > b.y

describe('placeBubble', () => {
  it('goes below the target when nothing is in the way', () => {
    const target = { x: 260, y: 64, width: 70, height: 32 }
    const spot = placeBubble(target, [], viewport)
    expect(spot.y).toBeGreaterThan(target.y + target.height)
  })

  it('moves aside rather than cover another control the step needs', () => {
    const target = { x: 260, y: 64, width: 70, height: 32 } // Sketch button
    const topPlane = { x: 270, y: 150, width: 200, height: 30 } // directly below
    const spot = placeBubble(target, [topPlane], viewport)
    expect(overlap(spot, topPlane)).toBe(false)
    expect(overlap(spot, target)).toBe(false)
  })

  it('goes above a target near the bottom of the screen', () => {
    const target = { x: 600, y: 860, width: 80, height: 30 }
    const spot = placeBubble(target, [], viewport)
    expect(spot.y + spot.height).toBeLessThan(target.y)
  })
})

describe('placeBubble when the obvious spots are taken', () => {
  it('slides along the row instead of covering a needed control', () => {
    const target = { x: 260, y: 64, width: 70, height: 32 }
    const avoid = [
      { x: 340, y: 64, width: 90, height: 32 }, // control to the right
      { x: 270, y: 150, width: 200, height: 110 }, // plane list below
    ]
    const spot = placeBubble(target, avoid, viewport)
    for (const r of [target, ...avoid]) expect(overlap(spot, r)).toBe(false)
  })
})

describe('placeBubble with a large drawing surface in the step', () => {
  it('may sit over the 3D viewport but never over a button', () => {
    const target = { x: 340, y: 64, width: 90, height: 32 } // Rectangle tool
    const topPlane = { x: 270, y: 150, width: 200, height: 30 }
    const viewportCanvas = { x: 500, y: 118, width: 650, height: 640 }
    const finish = { x: 440, y: 64, width: 100, height: 32 }
    const spot = placeBubble(target, [topPlane, viewportCanvas, finish], viewport)
    for (const r of [target, topPlane, finish]) expect(overlap(spot, r)).toBe(false)
  })
})

describe('placeBubble on a large target', () => {
  it('sits inside the target’s top-left corner', () => {
    const canvas = { x: 500, y: 140, width: 650, height: 640 }
    expect(placeBubble(canvas, [], viewport)).toMatchObject({ x: 512, y: 152 })
  })
})
