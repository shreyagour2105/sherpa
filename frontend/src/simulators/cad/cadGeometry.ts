import type { CadEdgeId, CadPlane, CadRectangle } from '@sherpa/shared'

/**
 * Pure 2D-sketch <-> 3D-world coordinate mapping for the three reference planes.
 * Units are millimetres (1 Three.js world unit = 1 mm).
 *
 * - top:   XZ plane (y = 0), sketch (x, y) -> world (x, 0, y), extrude +Y
 * - front: XY plane (z = 0), sketch (x, y) -> world (x, y, 0), extrude +Z
 * - right: YZ plane (x = 0), sketch (x, y) -> world (0, y, x), extrude +X
 */

export function planeRotation(plane: CadPlane): [number, number, number] {
  switch (plane) {
    case 'top':
      return [-Math.PI / 2, 0, 0]
    case 'front':
      return [0, 0, 0]
    case 'right':
      return [0, Math.PI / 2, 0]
  }
}

export function worldPointToSketch(plane: CadPlane, point: { x: number; y: number; z: number }): { x: number; y: number } {
  switch (plane) {
    case 'top':
      return { x: point.x, y: point.z }
    case 'front':
      return { x: point.x, y: point.y }
    case 'right':
      return { x: point.z, y: point.y }
  }
}

export function sketchRectCenterWorld(
  plane: CadPlane,
  rect: CadRectangle,
  offsetAlongNormal = 0,
): [number, number, number] {
  const cx = rect.x + rect.width / 2
  const cy = rect.y + rect.height / 2
  switch (plane) {
    case 'top':
      return [cx, offsetAlongNormal, cy]
    case 'front':
      return [cx, cy, offsetAlongNormal]
    case 'right':
      return [offsetAlongNormal, cy, cx]
  }
}

export function solidBoxDimensions(plane: CadPlane, rect: CadRectangle, depth: number): [number, number, number] {
  switch (plane) {
    case 'top':
      return [rect.width, depth, rect.height]
    case 'front':
      return [rect.width, rect.height, depth]
    case 'right':
      return [depth, rect.height, rect.width]
  }
}

export interface SelectableEdgeSpec {
  id: CadEdgeId
  position: [number, number, number]
  size: [number, number, number]
}

/**
 * Returns world-space hit-box / highlight bar specs for the four edges of the
 * extruded cap face so learners can click any edge directly in 3D.
 */
export function solidTopEdges(plane: CadPlane, rect: CadRectangle, depth: number): SelectableEdgeSpec[] {
  const [cx, cy, cz] = sketchRectCenterWorld(plane, rect, depth / 2)
  const [w, h, d] = solidBoxDimensions(plane, rect, depth)
  const t = 2.8 // clickable bar thickness in mm

  if (plane === 'top') {
    const topY = cy + h / 2
    return [
      { id: 'edge-top-front', position: [cx, topY, cz + d / 2], size: [w, t, t] },
      { id: 'edge-top-back', position: [cx, topY, cz - d / 2], size: [w, t, t] },
      { id: 'edge-top-left', position: [cx - w / 2, topY, cz], size: [t, t, d] },
      { id: 'edge-top-right', position: [cx + w / 2, topY, cz], size: [t, t, d] },
    ]
  }
  if (plane === 'front') {
    const frontZ = cz + d / 2
    return [
      { id: 'edge-top-front', position: [cx, cy + h / 2, frontZ], size: [w, t, t] },
      { id: 'edge-top-back', position: [cx, cy - h / 2, frontZ], size: [w, t, t] },
      { id: 'edge-top-left', position: [cx - w / 2, cy, frontZ], size: [t, h, t] },
      { id: 'edge-top-right', position: [cx + w / 2, cy, frontZ], size: [t, h, t] },
    ]
  }
  const rightX = cx + w / 2
  return [
    { id: 'edge-top-front', position: [rightX, cy + h / 2, cz], size: [t, t, d] },
    { id: 'edge-top-back', position: [rightX, cy - h / 2, cz], size: [t, t, d] },
    { id: 'edge-top-left', position: [rightX, cy, cz - d / 2], size: [t, h, t] },
    { id: 'edge-top-right', position: [rightX, cy, cz + d / 2], size: [t, h, t] },
  ]
}
