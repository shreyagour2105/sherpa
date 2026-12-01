import type { CadPlane, CadRectangle } from '@sherpa/shared'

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
