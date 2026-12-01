import { CAD_TARGET_IDS, type CadAction, type CadPlane, type CadRectangle, type CadState } from '@sherpa/shared'
import { Edges, Grid, Line, OrbitControls } from '@react-three/drei'
import { Canvas, type ThreeEvent } from '@react-three/fiber'
import { useEffect, useRef, useState } from 'react'
import * as THREE from 'three'
import type { OrbitControls as OrbitControlsImpl } from 'three-stdlib'
import { getExtrude, getSketch } from './cadReducer'
import { planeRotation, sketchRectCenterWorld, solidBoxDimensions, worldPointToSketch } from './cadGeometry'

type CameraGesture = 'orbit' | 'pan' | 'zoom'

/**
 * OrbitControls' end event doesn't say which gesture ended, so the wrapper
 * records it when the gesture starts: left-drag orbits, right-drag (or
 * Shift/Ctrl/Cmd + left-drag) pans, wheel or middle button zooms.
 */
function gestureFromPointer(e: { button: number; shiftKey: boolean; ctrlKey: boolean; metaKey: boolean }): CameraGesture {
  if (e.button === 2 || (e.button === 0 && (e.shiftKey || e.ctrlKey || e.metaKey))) return 'pan'
  if (e.button === 1) return 'zoom'
  return 'orbit'
}

interface CadViewportProps {
  state: CadState
  onAction: (action: CadAction) => void
  highlightedTarget?: string | null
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
    <sprite position={position} scale={[14, 5, 1]}>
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
  const planes: Array<{
    id: CadPlane
    label: string
    pos: [number, number, number]
  }> = [
    { id: 'top', label: 'Top', pos: [0, 0.05, 0] },
    { id: 'front', label: 'Front', pos: [0, 24, 0] },
    { id: 'right', label: 'Right', pos: [0, 24, 0] },
  ]

  const activePlane = state.activeSketch?.plane ?? null

  return (
    <group>
      {planes.map((plane) => {
        const isSelected =
          activePlane === plane.id || (state.selection?.kind === 'plane' && state.selection.id === plane.id)
        const isHighlighted = highlightedTarget === PLANE_TARGETS[plane.id]
        const color = PLANE_COLORS[plane.id]
        return (
          <group key={plane.id} position={plane.pos} rotation={planeRotation(plane.id)}>
            <mesh
              onClick={(e) => {
                e.stopPropagation()
                onSelectPlane(plane.id)
              }}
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
  onClick,
}: {
  plane: CadPlane
  rect: CadRectangle
  selected: boolean
  isPreview?: boolean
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
      <planeGeometry args={[rect.width, rect.height]} />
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

function AxesIndicator() {
  return (
    <group>
      <Line points={[[-120, 0.02, 0], [120, 0.02, 0]]} color="#c2410c" lineWidth={1.2} />
      <Line points={[[0, 0, 0], [0, 80, 0]]} color="#15803d" lineWidth={1.2} />
      <Line points={[[0, 0.02, -120], [0, 0.02, 120]]} color="#1d4ed8" lineWidth={1.2} />
    </group>
  )
}

function SceneContent({
  state,
  onAction,
  highlightedTarget,
  gestureRef,
}: CadViewportProps & { gestureRef: { current: CameraGesture } }) {
  const controlsRef = useRef<OrbitControlsImpl | null>(null)
  const lastResetCount = useRef(state.camera.resetCount)
  const [dragStart, setDragStart] = useState<{ x: number; y: number } | null>(null)
  const [dragCurrent, setDragCurrent] = useState<{ x: number; y: number } | null>(null)

  const sketch = getSketch(state)
  const extrude = getExtrude(state)
  const activePlane = state.activeSketch?.plane ?? null
  const isDrawingTool = state.mode === 'sketch' && activePlane !== null && state.activeTool === 'rectangle'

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

  // Solid or draft extrude preview geometry
  const extrudeDepth = extrude?.depth ?? (state.mode === 'extrude' && state.extrudeDraft?.profileId ? state.extrudeDraft.depth : null)
  const solidSelected = state.selection?.kind === 'solid'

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

      {/* Active sketch rectangle */}
      {state.activeSketch?.plane && state.activeSketch.rectangle && (
        <SketchRectangleMesh
          plane={state.activeSketch.plane}
          rect={state.activeSketch.rectangle}
          selected={false}
        />
      )}

      {/* Live drag preview */}
      {activePlane && previewRect && (
        <SketchRectangleMesh plane={activePlane} rect={previewRect} selected={false} isPreview />
      )}

      {/* Finished sketch profile */}
      {sketch && !extrude && (
        <SketchRectangleMesh
          plane={sketch.plane}
          rect={sketch.rectangle}
          selected={
            state.selection?.kind === 'profile' ||
            (state.mode === 'extrude' && state.extrudeDraft?.profileId === sketch.id)
          }
          onClick={() => onAction({ type: 'select_profile', target: CAD_TARGET_IDS.viewportProfile })}
        />
      )}

      {/* Extruded 3D solid (or live extrude preview) */}
      {sketch && extrudeDepth !== null && (
        <mesh
          position={sketchRectCenterWorld(sketch.plane, sketch.rectangle, extrudeDepth / 2)}
          onClick={(e) => {
            e.stopPropagation()
            if (extrude) {
              onAction({
                type: 'select_object',
                target: CAD_TARGET_IDS.viewportSolid,
                selection: { kind: 'solid', id: extrude.id },
              })
            }
          }}
        >
          <boxGeometry args={solidBoxDimensions(sketch.plane, sketch.rectangle, extrudeDepth)} />
          <meshStandardMaterial
            color={solidSelected ? '#56764b' : extrude ? '#9bb590' : '#cedcc5'}
            transparent={!extrude}
            opacity={extrude ? 1 : 0.65}
            roughness={0.45}
            metalness={0.08}
          />
          <Edges color={solidSelected ? '#1d2b18' : '#252923'} />
        </mesh>
      )}

      {/* Invisible pointer-capture plane when drawing a rectangle */}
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
        onEnd={() => onAction({ type: 'camera', target: CAD_TARGET_IDS.viewport, mode: gestureRef.current })}
      />
    </>
  )
}

export function CadViewport({ state, onAction, highlightedTarget }: CadViewportProps) {
  const gestureRef = useRef<CameraGesture>('orbit')
  return (
    <div
      data-sherpa-target={CAD_TARGET_IDS.viewport}
      onPointerDownCapture={(e) => {
        gestureRef.current = gestureFromPointer(e)
      }}
      onWheelCapture={() => {
        gestureRef.current = 'zoom'
      }}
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
        <SceneContent state={state} onAction={onAction} highlightedTarget={highlightedTarget} gestureRef={gestureRef} />
      </Canvas>

      {/* Compact viewport HUD */}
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
