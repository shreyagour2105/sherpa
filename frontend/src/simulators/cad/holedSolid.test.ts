import { describe, expect, it } from 'vitest'
import { buildHoledSolid, expectedVolume, meshVolume } from './holedSolid'

const rect = { x: 0, y: 0, width: 60, height: 40 }

/** The circle is a polygon, so volumes agree to within a tiny fraction rather than exactly. */
const near = (actual: number, expected: number) => expect(Math.abs(actual - expected) / expected).toBeLessThan(0.001)

describe('holed solid geometry', () => {
  for (const plane of ['top', 'front', 'right'] as const) {
    it(`a through hole removes real material on the ${plane} plane`, () => {
      const holes = [{ x: 30, y: 20, diameter: 10, through: true, depth: 8 }]
      const solid = meshVolume(buildHoledSolid(plane, rect, 8, holes))
      expect(solid).toBeGreaterThan(0)
      near(solid, expectedVolume(rect, 8, holes))
      expect(solid).toBeLessThan(60 * 40 * 8 - 600)
    })
  }

  it('a blind hole removes only its depth and leaves a floor', () => {
    const holes = [{ x: 30, y: 20, diameter: 10, through: false, depth: 3 }]
    const geoms = buildHoledSolid('top', rect, 8, holes)
    expect(geoms).toHaveLength(2)
    near(meshVolume(geoms), expectedVolume(rect, 8, holes))
  })

  it('multiple holes of different depths add up', () => {
    const holes = [
      { x: 10, y: 10, diameter: 4, through: true, depth: 8 },
      { x: 50, y: 10, diameter: 4, through: true, depth: 8 },
      { x: 30, y: 30, diameter: 12, through: false, depth: 4 },
    ]
    near(meshVolume(buildHoledSolid('top', rect, 8, holes)), expectedVolume(rect, 8, holes))
  })

  it('no holes is the plain block', () => {
    expect(meshVolume(buildHoledSolid('top', rect, 8, []))).toBeCloseTo(60 * 40 * 8, 3)
  })
})

describe('chamfered solid', () => {
  it('has exactly the block volume minus the removed wedge, on every plane and edge', async () => {
    const { buildChamferedSolid, expectedChamferVolume, meshVolume } = await import('./holedSolid')
    const rect = { x: -20, y: -15, width: 40, height: 30 }
    for (const plane of ['top', 'front', 'right'] as const)
      for (const edge of ['edge-top-front', 'edge-top-back', 'edge-top-left', 'edge-top-right'] as const) {
        const g = buildChamferedSolid(plane, rect, 12, edge, 3)
        expect(Math.abs(meshVolume([g]))).toBeCloseTo(expectedChamferVolume(rect, 12, edge, 3), 3)
      }
  })
})
