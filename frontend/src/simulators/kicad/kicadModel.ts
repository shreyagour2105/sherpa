import { KC_T, type FieldMap, type GhostAction, type LessonStep, type PracticeAction } from '@sherpa/shared'
import { done, pointAtTab, type PracticeBase } from '../practice/types'

export type Sym = 'battery' | 'resistor' | 'led'
export type Pin = 'bt1-pos' | 'bt1-neg' | 'r1-1' | 'r1-2' | 'd1-a' | 'd1-k'
export type Rats = 'a' | 'b' | 'c'

export interface KcState extends PracticeBase {
  view: 'schematic' | 'pcb'
  libraryOpen: boolean
  symbols: Sym[]
  wireTool: boolean
  pending: Pin | null
  wires: [Pin, Pin][]
  erc: { status: 'none' | 'pass' | 'fail'; messages: string[] }
  fpOpen: boolean
  fpRow: 'R1' | 'D1' | null
  fpDraft: { R1: string | null; D1: string | null }
  fpApplied: { R1: string | null; D1: string | null }
  pcbUpdated: boolean
  traces: Rats[]
  drc: { status: 'none' | 'pass' | 'fail'; messages: string[] }
}

const PIN_TARGET: Record<string, Pin> = {
  [KC_T.pinBtPos]: 'bt1-pos',
  [KC_T.pinBtNeg]: 'bt1-neg',
  [KC_T.pinR1]: 'r1-1',
  [KC_T.pinR2]: 'r1-2',
  [KC_T.pinDA]: 'd1-a',
  [KC_T.pinDK]: 'd1-k',
}
export const TARGET_OF_PIN = Object.fromEntries(Object.entries(PIN_TARGET).map(([t, p]) => [p, t])) as Record<Pin, string>
const PIN_SYM: Record<Pin, Sym> = { 'bt1-pos': 'battery', 'bt1-neg': 'battery', 'r1-1': 'resistor', 'r1-2': 'resistor', 'd1-a': 'led', 'd1-k': 'led' }
export const PIN_LABEL: Record<Pin, string> = { 'bt1-pos': 'BT1 +', 'bt1-neg': 'BT1 −', 'r1-1': 'R1 pin 1', 'r1-2': 'R1 pin 2', 'd1-a': 'D1 anode', 'd1-k': 'D1 cathode' }

const FP_OPTION: Record<string, { row: 'R1' | 'D1'; name: string }> = {
  [KC_T.fpR0805]: { row: 'R1', name: 'R_0805' },
  [KC_T.fpRTht]: { row: 'R1', name: 'R_Axial_P7.62mm' },
  [KC_T.fpLed3]: { row: 'D1', name: 'LED_D3.0mm' },
  [KC_T.fpLed5]: { row: 'D1', name: 'LED_D5.0mm' },
}
export const FP_OPTIONS = FP_OPTION
const RATS_TARGET: Record<string, Rats> = { [KC_T.ratsA]: 'a', [KC_T.ratsB]: 'b', [KC_T.ratsC]: 'c' }

const GOOD: [Pin, Pin][] = [
  ['bt1-pos', 'r1-1'],
  ['r1-2', 'd1-a'],
  ['d1-k', 'bt1-neg'],
]

export function initKicad(lessonId: string): KcState {
  const base: KcState = {
    revision: 0,
    lastAction: null,
    view: 'schematic',
    libraryOpen: false,
    symbols: [],
    wireTool: false,
    pending: null,
    wires: [],
    erc: { status: 'none', messages: [] },
    fpOpen: false,
    fpRow: null,
    fpDraft: { R1: null, D1: null },
    fpApplied: { R1: null, D1: null },
    pcbUpdated: false,
    traces: [],
    drc: { status: 'none', messages: [] },
  }
  if (lessonId === 'kicad-footprints' || lessonId === 'kicad-pcb') {
    const full = { ...base, symbols: ['battery', 'resistor', 'led'] as Sym[], wires: GOOD.map((w) => [...w] as [Pin, Pin]), erc: { status: 'pass' as const, messages: ['ERC: 0 errors, 0 warnings.'] } }
    if (lessonId === 'kicad-pcb') return { ...full, fpDraft: { R1: 'R_0805', D1: 'LED_D3.0mm' }, fpApplied: { R1: 'R_0805', D1: 'LED_D3.0mm' } }
    return full
  }
  return base
}

const has = (s: KcState, a: Pin, b: Pin | ((p: Pin) => boolean)) =>
  s.wires.some(([x, y]) => (x === a && (typeof b === 'function' ? b(y) : y === b)) || (y === a && (typeof b === 'function' ? b(x) : x === b)))
const isR = (p: Pin) => p === 'r1-1' || p === 'r1-2'

export function nets(s: KcState) {
  const bt1ToR1 = has(s, 'bt1-pos', isR)
  const r1ToD1 = has(s, 'd1-a', isR)
  const d1ToBt1 = has(s, 'd1-k', 'bt1-neg')
  const good = (w: [Pin, Pin]) => {
    const [a, b] = w
    const pair = (p: Pin, q: Pin) => (a === p && b === q) || (a === q && b === p)
    return (isR(a) && b === 'bt1-pos') || (isR(b) && a === 'bt1-pos') || (isR(a) && b === 'd1-a') || (isR(b) && a === 'd1-a') || pair('d1-k', 'bt1-neg')
  }
  // Both resistor pins on the same side is a short across the resistor.
  const rShort = has(s, 'r1-1', 'r1-2')
  const wrong = s.wires.filter((w) => !good(w)).length + (rShort ? 1 : 0)
  return { bt1ToR1, r1ToD1, d1ToBt1, wrong }
}

function runErc(s: KcState): KcState['erc'] {
  const msgs: string[] = []
  const all: Pin[] = ['bt1-pos', 'bt1-neg', 'r1-1', 'r1-2', 'd1-a', 'd1-k']
  for (const p of all) {
    if (!s.symbols.includes(PIN_SYM[p])) continue
    if (!s.wires.some(([a, b]) => a === p || b === p)) msgs.push(`Pin not connected: ${PIN_LABEL[p]}`)
  }
  if (has(s, 'bt1-pos', 'bt1-neg')) msgs.push('BT1 + is wired straight to BT1 −: a short circuit')
  if (has(s, 'd1-a', 'bt1-neg') || has(s, 'd1-k', isR)) msgs.push('D1 looks reversed: current must flow into the anode (A) and out of the cathode (K)')
  if (s.symbols.length < 3) msgs.push(`Only ${s.symbols.length} of 3 symbols placed`)
  return { status: msgs.length ? 'fail' : 'pass', messages: msgs.length ? [`ERC: ${msgs.length} error${msgs.length === 1 ? '' : 's'}.`, ...msgs] : ['ERC: 0 errors, 0 warnings.'] }
}

export function reduceKicad(s: KcState, a: PracticeAction): KcState {
  const t = a.target
  if (t === KC_T.viewSch) return done(s, a, { view: 'schematic' })
  if (t === KC_T.viewPcb) return done(s, a, { view: 'pcb', libraryOpen: false, fpOpen: false, wireTool: false, pending: null })
  if (t === KC_T.addSymbol) return done(s, a, { libraryOpen: !s.libraryOpen, wireTool: false, pending: null })
  const sym = t === KC_T.libBattery ? 'battery' : t === KC_T.libResistor ? 'resistor' : t === KC_T.libLed ? 'led' : null
  if (sym) {
    if (!s.libraryOpen) return done(s, a, {}, false, 'Open Add symbol first.')
    if (s.symbols.includes(sym)) return done(s, a, {}, false, `${sym === 'battery' ? 'BT1' : sym === 'resistor' ? 'R1' : 'D1'} is already on the sheet.`)
    return done(s, a, { symbols: [...s.symbols, sym], erc: { status: 'none', messages: [] } })
  }
  if (t === KC_T.wire) return done(s, a, { wireTool: !s.wireTool, pending: null, libraryOpen: false })
  const pin = PIN_TARGET[t]
  if (pin) {
    if (!s.symbols.includes(PIN_SYM[pin])) return done(s, a, {}, false, 'Place that part first.')
    if (!s.wireTool) return done(s, a, {}, false, 'Choose the Wire tool first, then click a pin to start a wire.')
    if (!s.pending) return done(s, a, { pending: pin })
    if (s.pending === pin) return done(s, a, { pending: null })
    if (has(s, s.pending, pin)) return done(s, a, { pending: null }, false, 'Those pins are already wired.')
    return done(s, a, { wires: [...s.wires, [s.pending, pin]], pending: null, erc: { status: 'none', messages: [] } })
  }
  if (t === KC_T.erc) return done(s, a, { erc: runErc(s), wireTool: false, pending: null })
  if (t === KC_T.footprints) {
    const r = runErc(s)
    if (r.status !== 'pass') return done(s, a, { erc: r }, false, 'Finish the schematic first: the electrical rules check must pass.')
    return done(s, a, { fpOpen: !s.fpOpen, fpRow: s.fpOpen ? null : s.fpRow })
  }
  if (t === KC_T.fpRowR1 || t === KC_T.fpRowD1) return done(s, a, { fpRow: t === KC_T.fpRowR1 ? 'R1' : 'D1' })
  const opt = FP_OPTION[t]
  if (opt) {
    if (!s.fpOpen) return done(s, a, {}, false, 'Open Assign footprints first.')
    if (s.fpRow !== opt.row) return done(s, a, {}, false, `${opt.name} is a footprint for ${opt.row}. Select the ${opt.row} row first.`)
    return done(s, a, { fpDraft: { ...s.fpDraft, [opt.row]: opt.name } })
  }
  if (t === KC_T.fpApply) {
    if (!s.fpDraft.R1 || !s.fpDraft.D1) return done(s, a, {}, false, 'Give both R1 and D1 a footprint before applying.')
    return done(s, a, { fpApplied: { ...s.fpDraft }, fpOpen: false, pcbUpdated: false, traces: [] })
  }
  if (t === KC_T.pcbUpdate) {
    if (!s.fpApplied.R1 || !s.fpApplied.D1) return done(s, a, {}, false, 'Assign footprints in the schematic first — the PCB needs to know each part’s shape.')
    return done(s, a, { pcbUpdated: true, drc: { status: 'none', messages: [] } })
  }
  const rats = RATS_TARGET[t]
  if (rats) {
    if (!s.pcbUpdated) return done(s, a, {}, false, 'Update the PCB from the schematic first.')
    if (s.traces.includes(rats)) return done(s, a, {}, false, 'That connection is already routed.')
    return done(s, a, { traces: [...s.traces, rats], drc: { status: 'none', messages: [] } })
  }
  if (t === KC_T.drc) {
    if (!s.pcbUpdated) return done(s, a, { drc: { status: 'fail', messages: ['DRC: the board is empty. Update the PCB from the schematic first.'] } })
    const missing = 3 - s.traces.length
    return done(s, a, {
      drc: missing
        ? { status: 'fail', messages: [`DRC: ${missing} unconnected item${missing === 1 ? '' : 's'}.`, 'Route every dashed ratsnest line with a copper trace.'] }
        : { status: 'pass', messages: ['DRC: 0 violations, 0 unconnected items. Ready to manufacture.'] },
    })
  }
  return done(s, a, {}, false, 'That control isn’t part of this simulator.')
}

export function kicadFields(s: KcState): FieldMap {
  const n = nets(s)
  return {
    view: s.view,
    'library.open': s.libraryOpen,
    'symbols.count': s.symbols.length,
    'sym.battery': s.symbols.includes('battery'),
    'sym.resistor': s.symbols.includes('resistor'),
    'sym.led': s.symbols.includes('led'),
    'wireTool.active': s.wireTool,
    'wire.pending': s.pending,
    'wire.count': s.wires.length,
    'net.bt1ToR1': n.bt1ToR1,
    'net.r1ToD1': n.r1ToD1,
    'net.d1ToBt1': n.d1ToBt1,
    'wire.wrong': n.wrong,
    'erc.status': s.erc.status,
    'erc.errors': Math.max(0, s.erc.messages.length - 1),
    'fpDialog.open': s.fpOpen,
    'fp.row': s.fpRow,
    'fp.r1': s.fpDraft.R1,
    'fp.d1': s.fpDraft.D1,
    'fp.applied': s.fpApplied.R1 !== null && s.fpApplied.D1 !== null,
    'pcb.updated': s.pcbUpdated,
    'pcb.traces': s.traces.length,
    'pcb.unrouted': s.pcbUpdated ? 3 - s.traces.length : 0,
    'drc.status': s.drc.status,
    'drc.errors': s.drc.status === 'fail' ? 1 : 0,
  }
}

const PARTNER: Partial<Record<Pin, Pin>> = { 'bt1-pos': 'r1-1', 'r1-1': 'bt1-pos', 'r1-2': 'd1-a', 'd1-a': 'r1-2', 'd1-k': 'bt1-neg', 'bt1-neg': 'd1-k' }

/** Points Ecto at whatever has to be opened first. */
export function kicadGuide(step: LessonStep, s: KcState): { target: string; action: GhostAction } | null {
  const t = step.target
  const pcbCtl = t === KC_T.pcbUpdate || t === KC_T.drc || t.startsWith('kc.pcb.rats')
  if (pcbCtl && s.view !== 'pcb') return pointAtTab(KC_T.viewPcb)
  const schCtl = !pcbCtl && t !== KC_T.viewPcb && t !== KC_T.viewSch
  if (schCtl && s.view !== 'schematic') return pointAtTab(KC_T.viewSch)
  if (t.startsWith('kc.lib.') && !s.libraryOpen) return pointAtTab(KC_T.addSymbol)
  if (t.startsWith('kc.pin.')) {
    if (!s.wireTool) return pointAtTab(KC_T.wire)
    if (s.pending && PARTNER[s.pending]) return pointAtTab(TARGET_OF_PIN[PARTNER[s.pending]!])
  }
  if ((t.startsWith('kc.fp.') || t === KC_T.fpApply) && !s.fpOpen) return pointAtTab(KC_T.footprints)
  return null
}
