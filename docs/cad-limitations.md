# Sherpa CAD Practice Simulator — Scope & Geometry Limitations

The Sherpa CAD simulator (`onshape-sim`) is an original, simplified browser practice environment built with Three.js, React Three Fiber, and Drei. It is not an industrial CAD kernel and is not affiliated with Onshape or Tinkercad.

## Supported Capabilities
- Single-sketch parametric workflow on `Top`, `Front`, or `Right` reference planes.
- Axis-aligned rectangular sketch profile with numeric `Width` and `Height` dimensions (`1–500 mm`).
- Linear extrusion (`1–500 mm`) generating a 3D solid mesh.
- Selectable 3D top-perimeter edges on the extruded solid (`edge-top-front`, `edge-top-back`, `edge-top-left`, `edge-top-right`).
- Fillet feature with radius validation (`0.5–50 mm`, bounded below half of the shortest block dimension).
- Interactive 3D orbit, pan, zoom, camera reset, feature tree, and object selection.

## Known Geometry Limitations
1. **Uniform Fillet Approximation**: The fillet feature uses `RoundedBoxGeometry` from Three.js, which rounds all edges of the rectangular block uniformly at the chosen radius rather than performing single-edge B-rep filleting.
2. **Single-Body Practice Part**: Each part supports one `Sketch 1`, one `Extrude 1`, and one `Fillet 1` feature. Arbitrary multi-sketch, boolean, hole, or loft operations are out of scope.
3. **No Industrial Precision Claims**: Geometry is intended for conceptual and workflow learning, not manufacturing tolerances or STEP/IGES export.
