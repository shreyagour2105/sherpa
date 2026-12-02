import type { CadHoleFeature, CadPlane, CadRectangle } from '@sherpa/shared'
import * as THREE from 'three'
import { ConvexGeometry } from 'three/examples/jsm/geometries/ConvexGeometry.js'
import type { CadEdgeId } from '@sherpa/shared'

/**
 * Real geometry for a plate with holes. The solid is rebuilt as stacked slabs; each slab is the plate
 * outline with the circles that cut through that layer subtracted (as true shape holes). A blind hole's
 * floor is therefore actual solid material, and a through hole is an opening you can see through.
 */
const CIRCLE_SEGMENTS = 48

type Hole = Pick<CadHoleFeature, 'x' | 'y' | 'diameter' | 'through' | 'depth'>

/** Sketch (x, y) and height `d` above the base, mapped to world space for each reference plane. */
export function toWorld(plane: CadPlane, x: number, y: number, d: number): [number, number, number] {
  if (plane === 'top') return [x, d, y]
  if (plane === 'front') return [x, y, d]
  return [d, y, x]
}

/** Boundaries between layers, measured up from the base of the plate. */
export function layerBounds(depth: number, holes: readonly Hole[]): number[] {
  const set = new Set<number>([0, depth])
  for (const h of holes) if (!h.through) set.add(Math.round((depth - h.depth) * 1e6) / 1e6)
  return [...set].filter((v) => v >= 0 && v <= depth).sort((a, b) => a - b)
}

export function buildHoledSolid(plane: CadPlane, rect: CadRectangle, depth: number, holes: readonly Hole[]): THREE.BufferGeometry[] {
  const bounds = layerBounds(depth, holes)
  const flip = plane !== 'front' // the mapping mirrors space, so triangle winding is reversed
  const out: THREE.BufferGeometry[] = []
  for (let i = 0; i < bounds.length - 1; i++) {
    const d0 = bounds[i]!
    const d1 = bounds[i + 1]!
    const shape = new THREE.Shape()
    shape.moveTo(rect.x, rect.y)
    shape.lineTo(rect.x + rect.width, rect.y)
    shape.lineTo(rect.x + rect.width, rect.y + rect.height)
    shape.lineTo(rect.x, rect.y + rect.height)
    shape.closePath()
    for (const h of holes) {
      if (!h.through && depth - h.depth > d0 + 1e-6) continue // blind hole does not reach this layer
      const path = new THREE.Path()
      path.absarc(h.x, h.y, h.diameter / 2, 0, Math.PI * 2, true)
      shape.holes.push(path)
    }
    const extruded = new THREE.ExtrudeGeometry(shape, { depth: d1 - d0, bevelEnabled: false, curveSegments: CIRCLE_SEGMENTS })
    const src = extruded.toNonIndexed().getAttribute('position')
    const positions = new Float32Array(src.count * 3)
    for (let v = 0; v < src.count; v++) {
      const [wx, wy, wz] = toWorld(plane, src.getX(v), src.getY(v), src.getZ(v) + d0)
      positions.set([wx, wy, wz], v * 3)
    }
    if (flip) {
      for (let t = 0; t < src.count; t += 3) {
        for (let k = 0; k < 3; k++) {
          const a = (t + 1) * 3 + k
          const b = (t + 2) * 3 + k
          const tmp = positions[a]!
          positions[a] = positions[b]!
          positions[b] = tmp
        }
      }
    }
    extruded.dispose()
    const geometry = new THREE.BufferGeometry()
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3))
    geometry.computeVertexNormals()
    out.push(geometry)
  }
  return out
}

/** Enclosed volume (mm³) of closed triangle meshes, by summing signed tetrahedra. Used to validate the geometry. */
export function meshVolume(geometries: readonly THREE.BufferGeometry[]): number {
  let total = 0
  for (const g of geometries) {
    const p = g.getAttribute('position')
    for (let i = 0; i < p.count; i += 3) {
      const [ax, ay, az, bx, by, bz, cx, cy, cz] = [p.getX(i), p.getY(i), p.getZ(i), p.getX(i + 1), p.getY(i + 1), p.getZ(i + 1), p.getX(i + 2), p.getY(i + 2), p.getZ(i + 2)]
      total += (ax * (by * cz - bz * cy) - ay * (bx * cz - bz * cx) + az * (bx * cy - by * cx)) / 6
    }
  }
  return total
}

/** Volume the hole cut removes from a plate, from the model alone (polygon-exact for 48 sides). */
export function expectedVolume(rect: CadRectangle, depth: number, holes: readonly Hole[]): number {
  const polyArea = (d: number) => (CIRCLE_SEGMENTS / 2) * (d / 2) ** 2 * Math.sin((2 * Math.PI) / CIRCLE_SEGMENTS)
  return rect.width * rect.height * depth - holes.reduce((v, h) => v + polyArea(h.diameter) * (h.through ? depth : h.depth), 0)
}

/**
 * Real geometry for a block with one chamfered top edge: the convex hull of the block's corners with the
 * two corners on that edge replaced by the points where the 45° cut meets the cap and the side face.
 * Edge sides are in sketch space: front = +y, back = -y, left = -x, right = +x.
 */
export function buildChamferedSolid(plane: CadPlane, rect: CadRectangle, depth: number, edgeId: CadEdgeId, c: number): THREE.BufferGeometry {
  const x0 = rect.x, x1 = rect.x + rect.width, y0 = rect.y, y1 = rect.y + rect.height
  const pts: [number, number, number][] = []
  for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] as const) pts.push([x, y, 0])
  const side = edgeId.replace('edge-top-', '')
  for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] as const) {
    const onEdge = (side === 'front' && y === y1) || (side === 'back' && y === y0) || (side === 'left' && x === x0) || (side === 'right' && x === x1)
    if (!onEdge) { pts.push([x, y, depth]); continue }
    const ix = side === 'left' ? c : side === 'right' ? -c : 0
    const iy = side === 'back' ? c : side === 'front' ? -c : 0
    pts.push([x + ix, y + iy, depth], [x, y, depth - c])
  }
  return new ConvexGeometry(pts.map((p) => new THREE.Vector3(...toWorld(plane, p[0], p[1], p[2]))))
}

/** Volume of a block after a chamfer: the removed wedge is a right triangle (c × c / 2) along the edge. */
export function expectedChamferVolume(rect: CadRectangle, depth: number, edgeId: CadEdgeId, c: number): number {
  const len = edgeId === 'edge-top-front' || edgeId === 'edge-top-back' ? rect.width : rect.height
  return rect.width * rect.height * depth - (c * c * len) / 2
}
