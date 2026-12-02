import { ContactShadows, Grid, OrbitControls, Outlines, RoundedBox } from '@react-three/drei'
import { Canvas } from '@react-three/fiber'
import type { Obj, ObjName } from './blenderModel'

/** Blender is Z-up; three.js is Y-up. */
const toThree = ([x, y, z]: Obj['loc']): [number, number, number] => [x, z, -y]

function Mesh({ o, selected, onPick }: { o: Obj; selected: boolean; onPick?: (n: ObjName) => void }) {
  const color = o.material?.hex ?? '#bdbdbd'
  const pick = onPick
    ? (e: { stopPropagation: () => void }) => {
        e.stopPropagation()
        onPick(o.name)
      }
    : undefined
  if (o.name === 'Cube') {
    return o.bevel ? (
      <RoundedBox args={[2, 2, 2]} radius={0.22} smoothness={Math.max(1, o.bevel.segments)} position={toThree(o.loc)} scale={o.scale} onClick={pick}>
        <meshStandardMaterial color={color} roughness={0.55} />
        {selected && <Outlines thickness={0.04} color="#ff9a1f" />}
      </RoundedBox>
    ) : (
      <mesh position={toThree(o.loc)} scale={o.scale} onClick={pick}>
        <boxGeometry args={[2, 2, 2]} />
        <meshStandardMaterial color={color} roughness={0.55} />
        {selected && <Outlines thickness={0.04} color="#ff9a1f" />}
      </mesh>
    )
  }
  if (o.name === 'Sphere') {
    return (
      <mesh position={toThree(o.loc)} scale={o.scale} onClick={pick}>
        <sphereGeometry args={[1, 32, 16]} />
        <meshStandardMaterial key={o.smooth ? 's' : 'f'} color={color} roughness={0.5} flatShading={!o.smooth} />
        {selected && <Outlines thickness={0.04} color="#ff9a1f" />}
      </mesh>
    )
  }
  return null
}

function Helpers({ objects, selected, onPick }: { objects: Obj[]; selected: ObjName | null; onPick: (n: ObjName) => void }) {
  return (
    <>
      {objects
        .filter((o) => o.name === 'Light' || o.name === 'Camera')
        .map((o) => (
          <mesh
            key={o.name}
            position={toThree(o.loc)}
            onClick={(e) => {
              e.stopPropagation()
              onPick(o.name)
            }}
          >
            {o.name === 'Light' ? <sphereGeometry args={[0.25, 12, 8]} /> : <coneGeometry args={[0.35, 0.6, 4]} />}
            <meshBasicMaterial color={selected === o.name ? '#ff9a1f' : o.name === 'Light' ? '#f3d36b' : '#252923'} wireframe={o.name === 'Camera'} />
          </mesh>
        ))}
    </>
  )
}

export function Viewport({ objects, selected, onPick }: { objects: Obj[]; selected: ObjName | null; onPick: (n: ObjName) => void }) {
  return (
    <Canvas camera={{ position: [7, 5.5, 8], fov: 40 }} gl={{ antialias: true }} style={{ background: '#3d3d3d' }}>
      <ambientLight intensity={0.55} />
      <directionalLight position={[5, 8, 4]} intensity={1.4} />
      <Grid args={[30, 30]} cellColor="#555" sectionColor="#6b6b6b" fadeDistance={28} position={[0, -1.001, 0]} infiniteGrid />
      {objects.map((o) => (
        <Mesh key={o.name} o={o} selected={selected === o.name} onPick={onPick} />
      ))}
      <Helpers objects={objects} selected={selected} onPick={onPick} />
      <OrbitControls makeDefault enableDamping target={[0, 0, 0]} />
    </Canvas>
  )
}

export function RenderImage({ objects }: { objects: Obj[] }) {
  const cam = objects.find((o) => o.name === 'Camera')
  const light = objects.find((o) => o.name === 'Light')
  return (
    <Canvas camera={{ position: cam ? toThree(cam.loc).map((v) => v * 0.9) as [number, number, number] : [7, 5, 8], fov: 38 }} gl={{ antialias: true, preserveDrawingBuffer: true }} style={{ background: 'linear-gradient(#e9e6dc, #c9c4b4)' }}>
      <ambientLight intensity={0.35} />
      <directionalLight position={light ? toThree(light.loc) : [4, 6, 1]} intensity={2.2} />
      <directionalLight position={[-6, 3, -2]} intensity={0.5} />
      {objects.map((o) => (
        <Mesh key={o.name} o={o} selected={false} />
      ))}
      <ContactShadows position={[0, -1, 0]} opacity={0.55} scale={14} blur={2.4} far={4} />
      <OrbitControls enabled={false} target={[0, 0, 0]} />
    </Canvas>
  )
}
