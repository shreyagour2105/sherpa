import { BL_T, type FieldMap, type GhostAction, type LessonStep, type PracticeAction } from '@sherpa/shared'
import { done, pointAtTab, type PracticeBase } from '../practice/types'

export type ObjName = 'Cube' | 'Sphere' | 'Light' | 'Camera'
export type PropTab = 'object' | 'modifiers' | 'material'
export const SWATCHES: Record<string, { name: string; hex: string }> = {
  [BL_T.swatchRed]: { name: 'red', hex: '#c0392b' },
  [BL_T.swatchBlue]: { name: 'blue', hex: '#2f6fb0' },
  [BL_T.swatchGreen]: { name: 'green', hex: '#3f8f4e' },
  [BL_T.swatchOrange]: { name: 'orange', hex: '#e07b28' },
}

export interface Obj {
  name: ObjName
  loc: [number, number, number]
  scale: number
  bevel: { segments: number } | null
  smooth: boolean
  material: { color: string; hex: string } | null
}

export interface BlState extends PracticeBase {
  objects: Obj[]
  selected: ObjName | null
  propTab: PropTab
  addMenuOpen: boolean
  drafts: Record<string, string>
  rendered: boolean
  renderOpen: boolean
}

const cube = (): Obj => ({ name: 'Cube', loc: [0, 0, 0], scale: 1, bevel: null, smooth: false, material: null })
const light = (): Obj => ({ name: 'Light', loc: [4, 1, 6], scale: 1, bevel: null, smooth: false, material: null })
const camera = (): Obj => ({ name: 'Camera', loc: [7, -7, 5], scale: 1, bevel: null, smooth: false, material: null })
const sphere = (x = 0, scale = 1): Obj => ({ name: 'Sphere', loc: [x, 0, 0], scale, bevel: null, smooth: false, material: null })

export function initBlender(lessonId: string): BlState {
  const base: BlState = { revision: 0, lastAction: null, objects: [cube(), light(), camera()], selected: null, propTab: 'object', addMenuOpen: false, drafts: {}, rendered: false, renderOpen: false }
  if (lessonId === 'blender-modeling') return { ...base, objects: [{ ...cube(), loc: [-1.5, 0, 0] }, light(), camera(), sphere(1.5, 0.8)] }
  if (lessonId === 'blender-render') {
    return { ...base, objects: [{ ...cube(), loc: [-1.5, 0, 0], bevel: { segments: 3 } }, light(), camera(), { ...sphere(1.5, 0.8), smooth: true }] }
  }
  return base
}

const SELECT: Record<string, ObjName> = { [BL_T.outCube]: 'Cube', [BL_T.outSphere]: 'Sphere', [BL_T.outLight]: 'Light', [BL_T.outCamera]: 'Camera' }
const LOC_AXIS: Record<string, number> = { [BL_T.locX]: 0, [BL_T.locY]: 1, [BL_T.locZ]: 2 }

const update = (s: BlState, name: ObjName, f: (o: Obj) => Obj) => s.objects.map((o) => (o.name === name ? f(o) : o))
export const objOf = (s: BlState, name: ObjName | null) => s.objects.find((o) => o.name === name) ?? null

export function reduceBlender(s: BlState, a: PracticeAction): BlState {
  const t = a.target
  if (SELECT[t]) {
    if (!objOf(s, SELECT[t])) return done(s, a, {}, false, 'That object isn’t in the scene yet.')
    return done(s, a, { selected: SELECT[t], drafts: {}, addMenuOpen: false })
  }
  if (t === BL_T.viewport) {
    const name = a.value as ObjName | undefined
    if (name && objOf(s, name)) return done(s, a, { selected: name, drafts: {} })
    return done(s, a, a.value === 'none' ? { selected: null, drafts: {} } : {})
  }
  if (t === BL_T.tabObject) return done(s, a, { propTab: 'object' })
  if (t === BL_T.tabModifiers) return done(s, a, { propTab: 'modifiers' })
  if (t === BL_T.tabMaterial) return done(s, a, { propTab: 'material' })
  if (t === BL_T.addMenu) return done(s, a, { addMenuOpen: !s.addMenuOpen })
  if (t === BL_T.addSphere || t === BL_T.addCube) {
    const name: ObjName = t === BL_T.addSphere ? 'Sphere' : 'Cube'
    if (objOf(s, name)) return done(s, a, { addMenuOpen: false }, false, `This practice scene already has a ${name.toLowerCase()}. Select it in the Outliner instead.`)
    return done(s, a, { objects: [...s.objects, name === 'Sphere' ? sphere() : cube()], selected: name, addMenuOpen: false, drafts: {}, propTab: 'object' })
  }
  if (t in LOC_AXIS || t === BL_T.scale) {
    if (!s.selected) return done(s, a, {}, false, 'Select an object first, in the Outliner or the viewport.')
    if (a.type !== 'set_text') return done(s, a, {})
    const raw = (a.value ?? '').slice(0, 12)
    const drafts = { ...s.drafts, [t]: raw }
    const n = Number(raw)
    if (raw.trim() === '' || !Number.isFinite(n)) return { ...s, drafts, revision: s.revision + 1, lastAction: null }
    if (t === BL_T.scale) {
      if (n <= 0 || n > 100) return done(s, a, { drafts }, false, 'Scale must be greater than 0 (1 is the original size).')
      return done(s, a, { drafts, objects: update(s, s.selected, (o) => ({ ...o, scale: n })) })
    }
    if (Math.abs(n) > 1000) return done(s, a, { drafts }, false, 'Keep locations between −1000 and 1000 m.')
    const axis = LOC_AXIS[t]
    return done(s, a, { drafts, objects: update(s, s.selected, (o) => ({ ...o, loc: o.loc.map((v, i) => (i === axis ? n : v)) as Obj['loc'] })) })
  }
  if (t === BL_T.addBevel) {
    if (s.selected !== 'Cube') return done(s, a, {}, false, 'Select the Cube first — the modifier is added to the selected object.')
    if (objOf(s, 'Cube')?.bevel) return done(s, a, {}, false, 'The cube already has a Bevel modifier.')
    return done(s, a, { objects: update(s, 'Cube', (o) => ({ ...o, bevel: { segments: 1 } })) })
  }
  if (t === BL_T.segments) {
    if (a.type !== 'set_text') return done(s, a, {})
    const raw = (a.value ?? '').slice(0, 4)
    const drafts = { ...s.drafts, [t]: raw }
    const n = Number(raw)
    if (!raw.trim() || !Number.isInteger(n)) return { ...s, drafts, revision: s.revision + 1, lastAction: null }
    if (n < 1 || n > 10) return done(s, a, { drafts }, false, 'Use between 1 and 10 segments here.')
    return done(s, a, { drafts, objects: update(s, 'Cube', (o) => (o.bevel ? { ...o, bevel: { segments: n } } : o)) })
  }
  if (t === BL_T.shadeSmooth || t === BL_T.shadeFlat) {
    if (!s.selected || s.selected === 'Light' || s.selected === 'Camera') return done(s, a, {}, false, 'Select a mesh (the cube or the sphere) first.')
    return done(s, a, { objects: update(s, s.selected, (o) => ({ ...o, smooth: t === BL_T.shadeSmooth })) })
  }
  if (t === BL_T.matNew) {
    if (s.selected !== 'Cube' && s.selected !== 'Sphere') return done(s, a, {}, false, 'Select the cube or the sphere first.')
    return done(s, a, { objects: update(s, s.selected, (o) => ({ ...o, material: o.material ?? { color: 'grey', hex: '#cfcfcf' } })) })
  }
  if (SWATCHES[t]) {
    const o = objOf(s, s.selected)
    if (!o || !o.material) return done(s, a, {}, false, 'Click New to give the object a material first.')
    const sw = SWATCHES[t]
    return done(s, a, { objects: update(s, o.name, (x) => ({ ...x, material: { color: sw.name, hex: sw.hex } })) })
  }
  if (t === BL_T.render) return done(s, a, { rendered: true, renderOpen: true, addMenuOpen: false })
  if (t === BL_T.renderClose) return done(s, a, { renderOpen: false })
  return done(s, a, {}, false, 'That control isn’t part of this simulator.')
}

export function blenderFields(s: BlState): FieldMap {
  const c = objOf(s, 'Cube')
  const sp = objOf(s, 'Sphere')
  return {
    selected: s.selected,
    propTab: s.propTab,
    'addMenu.open': s.addMenuOpen,
    'objects.count': s.objects.length,
    'sphere.exists': !!sp,
    'cube.x': c?.loc[0] ?? 0,
    'cube.y': c?.loc[1] ?? 0,
    'cube.z': c?.loc[2] ?? 0,
    'sphere.x': sp?.loc[0] ?? 0,
    'sphere.scale': sp?.scale ?? 0,
    'sphere.smooth': sp?.smooth ?? false,
    'cube.bevel': !!c?.bevel,
    'cube.bevelSegments': c?.bevel?.segments ?? 0,
    'cube.material': !!c?.material,
    'cube.color': c?.material?.color ?? null,
    'render.done': s.rendered,
    'render.open': s.renderOpen,
  }
}

const TAB_FOR: Record<string, PropTab> = {
  [BL_T.locX]: 'object',
  [BL_T.locY]: 'object',
  [BL_T.locZ]: 'object',
  [BL_T.scale]: 'object',
  [BL_T.addBevel]: 'modifiers',
  [BL_T.segments]: 'modifiers',
  [BL_T.matNew]: 'material',
  [BL_T.swatchRed]: 'material',
  [BL_T.swatchBlue]: 'material',
  [BL_T.swatchGreen]: 'material',
  [BL_T.swatchOrange]: 'material',
}
const TAB_TARGET: Record<PropTab, string> = { object: BL_T.tabObject, modifiers: BL_T.tabModifiers, material: BL_T.tabMaterial }
const OUTLINER: Record<string, string> = { Cube: BL_T.outCube, Sphere: BL_T.outSphere }

/** Steps name the object they act on in `path`; select it, then open the right properties tab. */
export function blenderGuide(step: LessonStep, s: BlState): { target: string; action: GhostAction } | null {
  if (s.renderOpen && step.target !== BL_T.renderClose) return pointAtTab(BL_T.renderClose)
  if (step.path && OUTLINER[step.path] && s.selected !== step.path && objOf(s, step.path as ObjName)) return pointAtTab(OUTLINER[step.path])
  const tab = TAB_FOR[step.target]
  if (tab && s.propTab !== tab) return pointAtTab(TAB_TARGET[tab])
  if (step.target === BL_T.addSphere && !s.addMenuOpen) return pointAtTab(BL_T.addMenu)
  return null
}
