import { BL_T } from '@sherpa/shared'
import { btn, primary, ring } from '../practice/styles'
import type { PracticeViewProps } from '../practice/types'
import { SimFrame } from '../practice/ui'
import { RenderImage, Viewport } from './BlenderScene'
import { SWATCHES, objOf, type BlState, type ObjName, type PropTab } from './blenderModel'

const OUT: { name: ObjName; target: string; icon: string }[] = [
  { name: 'Camera', target: BL_T.outCamera, icon: '◫' },
  { name: 'Cube', target: BL_T.outCube, icon: '▣' },
  { name: 'Light', target: BL_T.outLight, icon: '✦' },
  { name: 'Sphere', target: BL_T.outSphere, icon: '◍' },
]
const PTABS: [PropTab, string, string][] = [
  ['object', BL_T.tabObject, 'Object'],
  ['modifiers', BL_T.tabModifiers, 'Modifiers'],
  ['material', BL_T.tabMaterial, 'Material'],
]
const num = 'w-full rounded border border-white/15 bg-[#2b2b2b] px-2 py-1 font-mono text-[12px] text-[#e8e8e8] outline-none focus-visible:border-[#6aa0d8] disabled:opacity-50'

export function BlenderView({ state, onAction, highlightedTarget }: PracticeViewProps<BlState>) {
  const hl = (id: string) => ring(highlightedTarget === id)
  const click = (target: string) => () => onAction({ type: 'click', target })
  const sel = objOf(state, state.selected)
  const isMesh = sel?.name === 'Cube' || sel?.name === 'Sphere'
  const val = (t: string, v: number) => state.drafts[t] ?? String(+v.toFixed(3))
  const numberField = (t: string, label: string, v: number, disabled = false) => (
    <label className="block">
      <span className="text-[11px] text-[#bdbdbd]">{label}</span>
      <input inputMode="decimal" aria-label={label} data-sherpa-target={t} disabled={disabled} value={val(t, v)} onChange={(e) => onAction({ type: 'set_text', target: t, value: e.target.value })} className={`${num} ${hl(t)}`} />
    </label>
  )
  return (
    <SimFrame title="Practice 3D editor — scene.blend" note="simulated modelling tool, not affiliated with Blender">
      <div className="flex min-w-0 flex-1 flex-col bg-[#303030] text-[#e8e8e8]">
        <div className="relative flex shrink-0 items-center gap-1.5 border-b border-black/40 bg-[#262626] px-2 py-1">
          <div className="relative">
            <button type="button" aria-expanded={state.addMenuOpen} data-sherpa-target={BL_T.addMenu} onClick={click(BL_T.addMenu)} className={`rounded px-2 py-0.5 text-xs hover:bg-white/10 ${hl(BL_T.addMenu)}`}>
              Add ▾
            </button>
            {state.addMenuOpen && (
              <div role="menu" className="absolute top-full left-0 z-10 mt-1 w-40 rounded border border-black/50 bg-[#1f1f1f] p-1 text-xs shadow-lg">
                <p className="px-2 py-0.5 text-[10px] text-[#9a9a9a] uppercase">Mesh</p>
                <button role="menuitem" type="button" data-sherpa-target={BL_T.addCube} onClick={click(BL_T.addCube)} className={`block w-full rounded px-2 py-1 text-left hover:bg-[#4772b3] ${hl(BL_T.addCube)}`}>
                  ▣ Cube
                </button>
                <button role="menuitem" type="button" data-sherpa-target={BL_T.addSphere} onClick={click(BL_T.addSphere)} className={`block w-full rounded px-2 py-1 text-left hover:bg-[#4772b3] ${hl(BL_T.addSphere)}`}>
                  ◍ UV Sphere
                </button>
              </div>
            )}
          </div>
          <span className="mx-1 h-4 w-px bg-white/15" aria-hidden="true" />
          <span className="text-[11px] text-[#9a9a9a]">Object:</span>
          <button type="button" data-sherpa-target={BL_T.shadeSmooth} onClick={click(BL_T.shadeSmooth)} className={`rounded px-2 py-0.5 text-xs hover:bg-white/10 ${hl(BL_T.shadeSmooth)}`}>
            Shade Smooth
          </button>
          <button type="button" data-sherpa-target={BL_T.shadeFlat} onClick={click(BL_T.shadeFlat)} className={`rounded px-2 py-0.5 text-xs hover:bg-white/10 ${hl(BL_T.shadeFlat)}`}>
            Shade Flat
          </button>
          <span className="flex-1" />
          <button type="button" data-sherpa-target={BL_T.render} onClick={click(BL_T.render)} className={`rounded bg-[#4772b3] px-2.5 py-0.5 text-xs font-medium text-white hover:bg-[#5583c6] ${hl(BL_T.render)}`}>
            Render Image
          </button>
        </div>
        <div className="flex min-h-0 flex-1">
          <div data-sherpa-target={BL_T.viewport} data-sherpa-reveal="viewport" className="relative min-w-0 flex-1" aria-label="3D viewport: drag to orbit, scroll to zoom, click an object to select it">
            <Viewport objects={state.objects} selected={state.selected} onPick={(n) => onAction({ type: 'click', target: BL_T.viewport, value: n })} />
            <p className="pointer-events-none absolute top-2 left-2 text-[11px] text-[#cfcfcf]">
              {state.selected ? `Selected: ${state.selected}` : 'Nothing selected'} · drag to orbit, scroll to zoom
            </p>
            {state.renderOpen && (
              <div role="dialog" aria-label="Render result" className="absolute inset-3 flex flex-col overflow-hidden rounded-md border border-black/50 bg-[#1f1f1f] shadow-2xl">
                <div className="flex shrink-0 items-center justify-between px-3 py-1.5 text-xs">
                  <span>Render result · 1920 × 1080 · rendered in 0.8 s (simulated)</span>
                  <button type="button" data-sherpa-target={BL_T.renderClose} onClick={click(BL_T.renderClose)} className={`${btn} ${hl(BL_T.renderClose)}`}>
                    Close
                  </button>
                </div>
                <div className="min-h-0 flex-1">
                  <RenderImage objects={state.objects} />
                </div>
              </div>
            )}
          </div>
          <div className="flex w-60 shrink-0 flex-col border-l border-black/40 bg-[#2b2b2b] text-xs">
            <div className="shrink-0 border-b border-black/40 p-2">
              <p className="mb-1 text-[10px] tracking-wide text-[#9a9a9a] uppercase">Outliner — Scene Collection</p>
              <ul>
                {OUT.filter((o) => objOf(state, o.name)).map((o) => (
                  <li key={o.name}>
                    <button type="button" aria-pressed={state.selected === o.name} data-sherpa-target={o.target} onClick={click(o.target)} className={`flex w-full cursor-pointer items-center gap-2 rounded px-2 py-0.5 text-left ${state.selected === o.name ? 'bg-[#4772b3] text-white' : 'hover:bg-white/10'} ${hl(o.target)}`}>
                      <span aria-hidden="true">{o.icon}</span>
                      {o.name}
                    </button>
                  </li>
                ))}
              </ul>
            </div>
            <div role="tablist" aria-label="Properties" className="flex shrink-0 gap-1 border-b border-black/40 px-2 pt-1.5">
              {PTABS.map(([tab, t, label]) => (
                <button key={tab} type="button" role="tab" aria-selected={state.propTab === tab} data-sherpa-target={t} onClick={click(t)} className={`rounded-t px-2 py-1 ${state.propTab === tab ? 'bg-[#3d3d3d] text-white' : 'text-[#bdbdbd] hover:bg-white/5'} ${hl(t)}`}>
                  {label}
                </button>
              ))}
            </div>
            <div className="min-h-0 flex-1 space-y-2 overflow-auto bg-[#3d3d3d] p-2" data-sherpa-reveal="properties">
              {!sel ? (
                <p className="text-[#bdbdbd]">Select an object in the Outliner or the viewport.</p>
              ) : state.propTab === 'object' ? (
                <>
                  <p className="font-semibold">{sel.name}</p>
                  {numberField(BL_T.locX, 'Location X (m)', sel.loc[0])}
                  {numberField(BL_T.locY, 'Location Y (m)', sel.loc[1])}
                  {numberField(BL_T.locZ, 'Location Z (m)', sel.loc[2])}
                  {numberField(BL_T.scale, 'Scale (all axes)', sel.scale, !isMesh)}
                </>
              ) : state.propTab === 'modifiers' ? (
                <>
                  <p className="font-semibold">{sel.name} · Modifiers</p>
                  {sel.bevel ? (
                    <div className="rounded border border-white/10 p-2">
                      <p className="mb-1 font-medium">Bevel</p>
                      <label className="block">
                        <span className="text-[11px] text-[#bdbdbd]">Segments</span>
                        <input inputMode="numeric" aria-label="Bevel segments" data-sherpa-target={BL_T.segments} value={state.drafts[BL_T.segments] ?? String(sel.bevel.segments)} onChange={(e) => onAction({ type: 'set_text', target: BL_T.segments, value: e.target.value })} className={`${num} ${hl(BL_T.segments)}`} />
                      </label>
                    </div>
                  ) : (
                    <p className="text-[#bdbdbd]">No modifiers.</p>
                  )}
                  <button type="button" data-sherpa-target={BL_T.addBevel} onClick={click(BL_T.addBevel)} className={`w-full rounded border border-white/15 px-2 py-1 hover:bg-white/10 ${hl(BL_T.addBevel)}`}>
                    ＋ Add Modifier: Bevel
                  </button>
                </>
              ) : (
                <>
                  <p className="font-semibold">{sel.name} · Material</p>
                  {sel.material ? (
                    <>
                      <p className="text-[11px] text-[#bdbdbd]">Base Color: {sel.material.color}</p>
                      <div className="flex gap-1.5">
                        {Object.entries(SWATCHES).map(([t, sw]) => (
                          <button key={t} type="button" aria-label={`${sw.name} base colour`} data-sherpa-target={t} onClick={click(t)} className={`h-7 w-7 rounded border-2 ${sel.material?.color === sw.name ? 'border-white' : 'border-transparent'} ${hl(t)}`} style={{ background: sw.hex }} />
                        ))}
                      </div>
                    </>
                  ) : (
                    <button type="button" data-sherpa-target={BL_T.matNew} onClick={click(BL_T.matNew)} className={`${primary} w-full ${hl(BL_T.matNew)}`}>
                      ＋ New material
                    </button>
                  )}
                </>
              )}
            </div>
          </div>
        </div>
      </div>
    </SimFrame>
  )
}
