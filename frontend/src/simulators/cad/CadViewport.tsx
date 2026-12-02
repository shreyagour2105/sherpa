import { CAD_TARGET_IDS, type CadAction, type CadEdgeId, type CadHoleFeature, type CadPlane, type CadRectangle, type CadState } from '@sherpa/shared'
import { Edges, Grid, Line, OrbitControls } from '@react-three/drei'
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber'
import { useEffect, useMemo, useRef, useState } from 'react'
import * as THREE from 'three'
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { getChamfer, getExtrude, getFillet, getHoles, getSketch } from './cadReducer'
import { buildChamferedSolid, buildHoledSolid, toWorld } from './holedSolid'
import { planeRotation, sketchRectCenterWorld, solidBoxDimensions, solidTopEdges, worldPointToSketch } from './cadGeometry'

export interface ScreenRect {
  left: number
  top: number
  width: number
  height: number
}

interface CadViewportProps {
  state: CadState
  onAction: (action: CadAction) => void
  highlightedTarget?: string | null
  onSceneTargets?: (rects: Record<string, ScreenRect>) => void
}

const DEFAULT_CAMERA_POS: [number, number, number] = [95, 78, 110]

const PLANE_TARGETS: Record<CadPlane, (typeof CAD_TARGET_IDS)[keyof typeof CAD_TARGET_IDS]> = {
  top: CAD_TARGET_IDS.viewportPlaneTop,
  front: CAD_TARGET_IDS.viewportPlaneFront,
  right: CAD_TARGET_IDS.viewportPlaneRight,
}

const PLANE_COLORS: Record<CadPlane, string> = {
  top: '#56764b',
  front: '#3b6e8c',
  right: '#8c6239',
}

function createLabelTexture(text: string): THREE.CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 160
  canvas.height = 56
  const ctx = canvas.getContext('2d')
  if (ctx) {
    ctx.fillStyle = 'rgba(255, 255, 255, 0.92)'
    ctx.strokeStyle = 'rgba(37, 41, 35, 0.25)'
    ctx.lineWidth = 3
    ctx.beginPath()
    ctx.roundRect(4, 4, 152, 48, 10)
    ctx.fill()
    ctx.stroke()
    ctx.fillStyle = '#252923'
    ctx.font = '600 24px system-ui, sans-serif'
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.fillText(text, 80, 29)
  }
  const texture = new THREE.CanvasTexture(canvas)
  texture.needsUpdate = true
  return texture
}

function PlaneLabel({ text, position }: { text: string; position: [number, number, number] }) {
  const [texture] = useState(() => createLabelTexture(text))
  useEffect(() => () => texture.dispose(), [texture])
  return (
    <sprite position={position} scale={[14, 5, 1]} raycast={() => null}>
      <spriteMaterial map={texture} transparent depthTest={false} />
    </sprite>
  )
}

function ReferencePlanes({
  state,
  onSelectPlane,
  highlightedTarget,
}: {
  state: CadState
  onSelectPlane: (plane: CadPlane) => void
  highlightedTarget?: string | null
}) {
  const planes: Array<{ id: CadPlane; label: string; pos: [number, number, number] }> = [
    { id: 'top', label: 'Top', pos: [0, 0.05, 0] },
    { id: 'front', label: 'Front', pos: [0, 24, 0] },
    { id: 'right', label: 'Right', pos: [0, 24, 0] },
  ]

  const activePlane = state.activeSketch?.plane ?? null
  const hasSolid = getExtrude(state) !== null

  return (
    <group>
      {planes.map((plane) => {
        if (state.mode === 'sketch' && activePlane && activePlane !== plane.id) {
          return null
        }
        const isSelected =
          activePlane === plane.id || (state.selection?.kind === 'plane' && state.selection.id === plane.id)
        const isHighlighted = highlightedTarget === PLANE_TARGETS[plane.id]
        const color = PLANE_COLORS[plane.id]
        return (
          <group key={plane.id} position={plane.pos} rotation={planeRotation(plane.id)}>
            <mesh
              onClick={
                hasSolid
                  ? undefined
                  : (e) => {
                      if (e.delta > 5) return
                      e.stopPropagation()
                      onSelectPlane(plane.id)
                    }
              }
            >
              <planeGeometry args={[52, 52]} />
              <meshBasicMaterial
                color={color}
                transparent
                opacity={isSelected ? 0.24 : isHighlighted ? 0.2 : 0.08}
                side={THREE.DoubleSide}
                depthWrite={false}
              />
              <Edges color={isSelected || isHighlighted ? '#252923' : color} />
            </mesh>
            <PlaneLabel text={plane.label} position={[18, 18, 0.2]} />
          </group>
        )
      })}
    </group>
  )
}

function SketchRectangleMesh({
  plane,
  rect,
  selected,
  isPreview,
  circle,
  onClick,
}: {
  plane: CadPlane
  rect: CadRectangle
  selected: boolean
  isPreview?: boolean
  circle?: boolean
  onClick?: () => void
}) {
  const pos = sketchRectCenterWorld(plane, rect, 0.15)
  const rot = planeRotation(plane)
  return (
    <mesh
      position={pos}
      rotation={rot}
      onClick={(e) => {
        if (!onClick) return
        e.stopPropagation()
        onClick()
      }}
    >
      {circle ? <circleGeometry args={[rect.width / 2, 48]} /> : <planeGeometry args={[rect.width, rect.height]} />}
      <meshBasicMaterial
        color={selected ? '#3d5e33' : isPreview ? '#56764b' : '#6c8d5e'}
        transparent
        opacity={selected ? 0.48 : isPreview ? 0.25 : 0.34}
        side={THREE.DoubleSide}
        depthWrite={false}
      />
      <Edges color={selected ? '#1d2b18' : '#252923'} />
    </mesh>
  )
}

function SolidPartMesh({
  plane,
  rect,
  depth,
  filletRadius,
  chamferEdge,
  circle,
  isPreview,
  solidSelected,
  selectedEdgeId,
  edgeHighlighted,
  holes,
  draftHole,
  onPlaceHole,
  onSelectSolid,
  onSelectEdge,
}: {
  plane: CadPlane
  rect: CadRectangle
  depth: number
  filletRadius: number | null
  chamferEdge: { edgeId: CadEdgeId; distance: number } | null
  circle: boolean
  isPreview: boolean
  solidSelected: boolean
  selectedEdgeId: CadEdgeId | null
  edgeHighlighted: boolean
  holes: readonly CadHoleFeature[]
  draftHole: { x: number; y: number; diameter: number } | null
  onPlaceHole: ((x: number, y: number) => void) | null
  onSelectSolid: () => void
  onSelectEdge: (edgeId: CadEdgeId) => void
}) {
  const [hoveredEdge, setHoveredEdge] = useState<CadEdgeId | null>(null)
  const dims = solidBoxDimensions(plane, rect, depth)
  const pos = sketchRectCenterWorld(plane, rect, depth / 2)
  const edges = useMemo(() => solidTopEdges(plane, rect, depth), [plane, rect, depth])

  const roundedGeom = useMemo(() => {
    if (!filletRadius || filletRadius <= 0) return null
    return new RoundedBoxGeometry(dims[0], dims[1], dims[2], 4, filletRadius)
  }, [dims, filletRadius])

  useEffect(() => () => roundedGeom?.dispose(), [roundedGeom])

  const chamferGeom = useMemo(
    () => (chamferEdge && !circle ? buildChamferedSolid(plane, rect, depth, chamferEdge.edgeId, chamferEdge.distance) : null),
    [plane, rect, depth, chamferEdge, circle],
  )
  useEffect(() => () => chamferGeom?.dispose(), [chamferGeom])

  // With holes the part is real geometry: stacked slabs whose outlines contain the cut circles.
  const holedGeoms = useMemo(() => (holes.length > 0 ? buildHoledSolid(plane, rect, depth, holes) : null), [plane, rect, depth, holes])
  useEffect(() => () => holedGeoms?.forEach((g) => g.dispose()), [holedGeoms])
  const draftRing = useMemo(() => {
    if (!draftHole) return null
    const pts: [number, number, number][] = []
    for (let i = 0; i <= 48; i++) {
      const a = (i / 48) * Math.PI * 2
      pts.push(toWorld(plane, draftHole.x + Math.cos(a) * (draftHole.diameter / 2), draftHole.y + Math.sin(a) * (draftHole.diameter / 2), depth + 0.3))
    }
    return pts
  }, [plane, depth, draftHole])
  const handleSolidClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation()
    if (isPreview) return
    if (onPlaceHole) {
      const p = worldPointToSketch(plane, e.point)
      onPlaceHole(p.x, p.y)
      return
    }
    onSelectSolid()
  }

  const material = (
    <meshStandardMaterial
      color={solidSelected ? '#56764b' : isPreview ? '#cedcc5' : '#9ab48f'}
      transparent={isPreview}
      opacity={isPreview ? 0.65 : 1}
      roughness={0.42}
      metalness={0.08}
    />
  )

  if (circle) {
    const rot: [number, number, number] = plane === 'top' ? [0, 0, 0] : plane === 'front' ? [Math.PI / 2, 0, 0] : [0, 0, Math.PI / 2]
    return (
      <mesh position={pos} rotation={rot} onClick={handleSolidClick}>
        <cylinderGeometry args={[rect.width / 2, rect.width / 2, depth, 64]} />
        {material}
        <Edges color={solidSelected ? '#1d2b18' : '#252923'} threshold={20} />
      </mesh>
    )
  }

  if (chamferGeom) {
    return (
      <mesh geometry={chamferGeom} onClick={handleSolidClick}>
        {material}
        <Edges color={solidSelected ? '#1d2b18' : '#252923'} threshold={20} />
      </mesh>
    )
  }

  if (holedGeoms) {
    return (
      <group>
        {holedGeoms.map((g, i) => (
          <mesh key={i} geometry={g} onClick={handleSolidClick}>
            {material}
            <Edges color={solidSelected ? '#1d2b18' : '#252923'} threshold={20} />
          </mesh>
        ))}
        {draftRing && <Line points={draftRing} color="#d97706" lineWidth={2} />}
      </group>
    )
  }

  return (
    <group>
      <mesh position={pos} geometry={roundedGeom ?? undefined} onClick={handleSolidClick}>
        {!roundedGeom && <boxGeometry args={dims} />}
        <meshStandardMaterial
          color={solidSelected ? '#56764b' : isPreview ? '#cedcc5' : '#9ab48f'}
          transparent={isPreview}
          opacity={isPreview ? 0.65 : 1}
          roughness={0.42}
          metalness={0.08}
        />
        {!roundedGeom && <Edges color={solidSelected ? '#1d2b18' : '#252923'} />}
      </mesh>

      {/* Selectable 3D top edges on the solid */}
      {!isPreview && !circle &&
        edges.map((edge) => {
          const isEdgeSelected = selectedEdgeId === edge.id
          const isHovered = hoveredEdge === edge.id
          return (
            <mesh
              key={edge.id}
              position={edge.position}
              onPointerOver={(e) => {
                e.stopPropagation()
                setHoveredEdge(edge.id)
              }}
              onPointerOut={() => setHoveredEdge((prev) => (prev === edge.id ? null : prev))}
              onClick={(e) => {
                e.stopPropagation()
                onSelectEdge(edge.id)
              }}
            >
              <boxGeometry args={edge.size} />
              <meshBasicMaterial
                color={isEdgeSelected ? '#d97706' : isHovered || edgeHighlighted ? '#56764b' : '#252923'}
                transparent
                opacity={isEdgeSelected ? 0.95 : isHovered ? 0.75 : edgeHighlighted ? 0.4 : 0.01}
              />
            </mesh>
          )
        })}
    </group>
  )
}

function AxesIndicator() {
  return (
    <group>
      <Line points={[[-120, 0.02, 0], [120, 0.02, 0]]} color="#c2410c" lineWidth={1.2} />
      <Line points={[[0, 0, 0], [0, 80, 0]]} color="#15803d" lineWidth={1.2} />
      <Line points={[[0, 0.02, -120], [0, 0.02, 120]]} color="#1d4ed8" lineWidth={1.2} />
    </group>
  )
}

function SceneTargetProjector({
  state,
  onSceneTargets,
}: {
  state: CadState
  onSceneTargets?: (rects: Record<string, ScreenRect>) => void
}) {
  const { camera, gl } = useThree()
  const prevSig = useRef('')
  const sketch = getSketch(state)
  const extrude = getExtrude(state)

  useFrame(() => {
    if (!onSceneTargets) return
    const rect = gl.domElement.getBoundingClientRect()
    if (rect.width === 0 || rect.height === 0) return

    const project = (x: number, y: number, z: number, boxSize = 44): ScreenRect => {
      const v = new THREE.Vector3(x, y, z).project(camera)
      const sx = rect.left + ((v.x + 1) / 2) * rect.width
      const sy = rect.top + ((-v.y + 1) / 2) * rect.height
      return { left: sx - boxSize / 2, top: sy - boxSize / 2, width: boxSize, height: boxSize }
    }

    const targets: Record<string, ScreenRect> = {
      [CAD_TARGET_IDS.viewportPlaneTop]: project(0, 0.05, 0, 72),
      [CAD_TARGET_IDS.viewportPlaneFront]: project(0, 24, 0, 72),
      [CAD_TARGET_IDS.viewportPlaneRight]: project(0, 24, 0, 72),
    }

    if (sketch) {
      const [px, py, pz] = sketchRectCenterWorld(sketch.plane, sketch.rectangle, 0.15)
      targets[CAD_TARGET_IDS.viewportProfile] = project(px, py, pz, 64)
    }
    if (sketch && extrude) {
      const [sx, sy, sz] = sketchRectCenterWorld(sketch.plane, sketch.rectangle, extrude.depth / 2)
      targets[CAD_TARGET_IDS.viewportSolid] = project(sx, sy, sz, 76)
      const topEdges = solidTopEdges(sketch.plane, sketch.rectangle, extrude.depth)
      const frontEdge = topEdges[0]
      if (frontEdge) {
        targets[CAD_TARGET_IDS.viewportEdge] = project(
          frontEdge.position[0],
          frontEdge.position[1],
          frontEdge.position[2],
          40,
        )
      }
    }

    const sig = Object.entries(targets)
      .map(([k, r]) => `${k}:${Math.round(r.left / 2)},${Math.round(r.top / 2)}`)
      .join('|')
    if (sig !== prevSig.current) {
      prevSig.current = sig
      onSceneTargets(targets)
    }
  })

  return null
}

function SceneContent({ state, onAction, highlightedTarget, onSceneTargets }: CadViewportProps) {
  const controlsRef = useRef<OrbitControlsImpl | null>(null)
  const lastResetCount = useRef(state.camera.resetCount)
  const lastAlignedPlane = useRef<CadPlane | null>(null)
  const prevCamRef = useRef<{ dist: number; target: THREE.Vector3 } | null>(null)
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null)
  const [dragCurrent, setDragCurrent] = useState<{ x: number; y: number } | null>(null)

  const sketch = getSketch(state)
  const extrude = getExtrude(state)
  const fillet = getFillet(state)
  const chamfer = getChamfer(state)
  const holes = useMemo(() => getHoles(state), [state.features]) // eslint-disable-line react-hooks/exhaustive-deps
  const activePlane = state.activeSketch?.plane ?? null
  const isDrawingTool = state.mode === 'sketch' && activePlane !== null && state.activeTool === 'rectangle'

  useEffect(() => {
    if (state.mode === 'sketch' && activePlane && activePlane !== lastAlignedPlane.current && controlsRef.current) {
      lastAlignedPlane.current = activePlane
      const pos: [number, number, number] =
        activePlane === 'top' ? [0, 125, 0.01] : activePlane === 'front' ? [0, 0, 125] : [125, 0, 0]
      controlsRef.current.object.position.set(...pos)
      controlsRef.current.target.set(0, 0, 0)
      controlsRef.current.update()
    } else if (state.mode !== 'sketch') {
      lastAlignedPlane.current = null
    }
  }, [state.mode, activePlane])

  useEffect(() => {
    if (state.camera.resetCount !== lastResetCount.current && controlsRef.current) {
      lastResetCount.current = state.camera.resetCount
      controlsRef.current.object.position.set(...DEFAULT_CAMERA_POS)
      controlsRef.current.target.set(0, 0, 0)
      controlsRef.current.update()
    }
  }, [state.camera.resetCount])

  const previewRect: CadRectangle | null =
    dragStart && dragCurrent
      ? {
          x: Math.min(dragStart.x, dragCurrent.x),
          y: Math.min(dragStart.y, dragCurrent.y),
          width: Math.max(0.5, Math.abs(dragCurrent.x - dragStart.x)),
          height: Math.max(0.5, Math.abs(dragCurrent.y - dragStart.y)),
        }
      : null

  const handleCatchDown = (e: ThreeEvent<PointerEvent>) => {
    if (!isDrawingTool || !activePlane) return
    e.stopPropagation()
    const pt = worldPointToSketch(activePlane, e.point)
    setDragStart(pt)
    setDragCurrent(pt)
  }

  const handleCatchMove = (e: ThreeEvent<PointerEvent>) => {
    if (!isDrawingTool || !activePlane || !dragStart) return
    e.stopPropagation()
    setDragCurrent(worldPointToSketch(activePlane, e.point))
  }

  const handleCatchUp = (e: ThreeEvent<PointerEvent>) => {
    if (!isDrawingTool || !activePlane || !dragStart) return
    e.stopPropagation()
    const end = worldPointToSketch(activePlane, e.point)
    onAction({
      type: 'draw_rectangle',
      target: CAD_TARGET_IDS.viewport,
      x1: dragStart.x,
      y1: dragStart.y,
      x2: end.x,
      y2: end.y,
    })
    setDragStart(null)
    setDragCurrent(null)
  }

  const extrudeDepth = extrude?.depth ?? (state.mode === 'extrude' && state.extrudeDraft?.profileId ? state.extrudeDraft.depth : null)
  const activeFilletRadius =
    fillet?.radius ?? (state.mode === 'fillet' && state.filletDraft?.edgeId ? state.filletDraft.radius : null)
  const chamferEdge = chamfer
    ? { edgeId: chamfer.edgeId, distance: chamfer.distance }
    : state.mode === 'chamfer' && state.chamferDraft?.edgeId
      ? { edgeId: state.chamferDraft.edgeId, distance: state.chamferDraft.distance }
      : null
  const selectedEdgeId =
    state.filletDraft?.edgeId ?? state.chamferDraft?.edgeId ?? (state.selection?.kind === 'edge' ? state.selection.id : null)

  return (
    <>
      <color attach="background" args={['#f7f6f2']} />
      <ambientLight intensity={1.1} />
      <directionalLight position={[110, 160, 90]} intensity={1.15} />
      <directionalLight position={[-100, 90, 110]} intensity={0.65} />
      <directionalLight position={[0, -60, -90]} intensity={0.35} />

      <Grid
        args={[240, 24]}
        cellSize={10}
        cellThickness={0.6}
        cellColor="#d6d3c9"
        sectionSize={50}
        sectionThickness={1}
        sectionColor="#b6b2a6"
        fadeDistance={360}
        position={[0, 0, 0]}
      />
      <AxesIndicator />

      <ReferencePlanes
        state={state}
        highlightedTarget={highlightedTarget}
        onSelectPlane={(plane) => onAction({ type: 'select_plane', target: PLANE_TARGETS[plane], plane })}
      />

      {state.activeSketch?.plane && state.activeSketch.rectangle && (
        <SketchRectangleMesh plane={state.activeSketch.plane} rect={state.activeSketch.rectangle} selected={false} circle={state.activeSketch.shape === 'circle'} />
      )}

      {activePlane && previewRect && (
        <SketchRectangleMesh plane={activePlane} rect={previewRect} selected={false} isPreview />
      )}

      {sketch && !extrude && (
        <SketchRectangleMesh
          plane={sketch.plane}
          rect={sketch.rectangle}
          circle={sketch.shape === 'circle'}
          selected={
            state.selection?.kind === 'profile' ||
            (state.mode === 'extrude' && state.extrudeDraft?.profileId === sketch.id)
          }
          onClick={() => onAction({ type: 'select_profile', target: CAD_TARGET_IDS.viewportProfile })}
        />
      )}

      {sketch && extrudeDepth !== null && (
        <SolidPartMesh
          plane={sketch.plane}
          rect={sketch.rectangle}
          depth={extrudeDepth}
          filletRadius={activeFilletRadius}
          chamferEdge={chamferEdge}
          circle={sketch.shape === 'circle'}
          isPreview={!extrude}
          solidSelected={state.selection?.kind === 'solid'}
          selectedEdgeId={selectedEdgeId}
          edgeHighlighted={highlightedTarget === CAD_TARGET_IDS.viewportEdge}
          holes={holes}
          draftHole={state.mode === 'hole' ? state.holeDraft : null}
          onPlaceHole={state.mode === 'hole' ? (x, y) => onAction({ type: 'place_hole', target: CAD_TARGET_IDS.viewport, x, y }) : null}
          onSelectSolid={() => {
            if (extrude) {
              onAction({
                type: 'select_object',
                target: CAD_TARGET_IDS.viewportSolid,
                selection: { kind: 'solid', id: extrude.id },
              })
            }
          }}
          onSelectEdge={(edgeId) =>
            onAction({ type: 'select_edge', target: CAD_TARGET_IDS.viewportEdge, edgeId })
          }
        />
      )}

      {isDrawingTool && activePlane && (
        <mesh
          position={[0, 0, 0]}
          rotation={planeRotation(activePlane)}
          onPointerDown={handleCatchDown}
          onPointerMove={handleCatchMove}
          onPointerUp={handleCatchUp}
        >
          <planeGeometry args={[500, 500]} />
          <meshBasicMaterial transparent opacity={0} side={THREE.DoubleSide} depthWrite={false} />
        </mesh>
      )}

      <OrbitControls
        ref={controlsRef}
        makeDefault
        enableDamping
        dampingFactor={0.08}
        enabled={!isDrawingTool}
        minDistance={30}
        maxDistance={400}
        onStart={() => {
          if (!controlsRef.current) return
          const ctrl = controlsRef.current
          prevCamRef.current = {
            dist: ctrl.object.position.distanceTo(ctrl.target),
            target: ctrl.target.clone(),
          }
        }}
        onEnd={() => {
          const ctrl = controlsRef.current
          const prev = prevCamRef.current
          if (!ctrl || !prev) {
            onAction({ type: 'camera', target: CAD_TARGET_IDS.viewport, mode: 'orbit' })
            return
          }
          const nextDist = ctrl.object.position.distanceTo(ctrl.target)
          const targetMoved = ctrl.target.distanceTo(prev.target) > 0.25
          const distChanged = Math.abs(nextDist - prev.dist) > 0.5
          const mode = targetMoved ? 'pan' : distChanged ? 'zoom' : 'orbit'
          onAction({ type: 'camera', target: CAD_TARGET_IDS.viewport, mode })
        }}
      />

      <SceneTargetProjector state={state} onSceneTargets={onSceneTargets} />
    </>
  )
}

export function CadViewport({ state, onAction, highlightedTarget, onSceneTargets }: CadViewportProps) {
  return (
    <div
      data-sherpa-target={CAD_TARGET_IDS.viewport}
      className={`relative w-full h-full min-h-[420px] rounded-lg border bg-[#f7f6f2] overflow-hidden ${
        highlightedTarget === CAD_TARGET_IDS.viewport ? 'ring-2 ring-[#56764b] border-[#56764b]' : 'border-black/15'
      }`}
    >
      <Canvas
        camera={{ position: DEFAULT_CAMERA_POS, fov: 42, near: 0.5, far: 2000 }}
        gl={{ antialias: true, preserveDrawingBuffer: true }}
        onPointerMissed={() => {
          if (state.mode === 'part' && state.selection) {
            onAction({ type: 'select_object', target: CAD_TARGET_IDS.viewport, selection: null })
          }
        }}
      >
        <SceneContent
          state={state}
          onAction={onAction}
          highlightedTarget={highlightedTarget}
          onSceneTargets={onSceneTargets}
        />
      </Canvas>

      <div className="pointer-events-none absolute left-3 bottom-3 flex flex-wrap gap-2 text-[11px] text-[#252923]/80 bg-white/85 backdrop-blur-xs px-2.5 py-1 rounded border border-black/10">
        <span>Drag: Orbit</span>
        <span>·</span>
        <span>Right-drag: Pan</span>
        <span>·</span>
        <span>Scroll: Zoom</span>
        {state.mode === 'sketch' && state.activeTool === 'rectangle' && (
          <>
            <span>·</span>
            <span className="font-medium text-[#56764b]">Click and drag on the plane to draw</span>
          </>
        )}
      </div>
    </div>
  )
}
