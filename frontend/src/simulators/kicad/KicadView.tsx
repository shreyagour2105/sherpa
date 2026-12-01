import { KC_T, type PracticeAction } from '@sherpa/shared'
import type { KeyboardEvent } from 'react'
import { btn, primary, ring, tabCls } from '../practice/styles'
import type { PracticeViewProps } from '../practice/types'
import { SimFrame } from '../practice/ui'
import { FP_OPTIONS, PIN_LABEL, TARGET_OF_PIN, type KcState, type Pin } from './kicadModel'

const POS: Record<Pin, [number, number]> = {
  'bt1-pos': [90, 120],
  'bt1-neg': [90, 230],
  'r1-1': [240, 70],
  'r1-2': [360, 70],
  'd1-a': [500, 120],
  'd1-k': [500, 230],
}
const INK = '#7a1f1f'
const WIRE = '#2f6b3a'

function svgButton(onAction: (a: PracticeAction) => void, target: string) {
  return {
    role: 'button',
    tabIndex: 0,
    'data-sherpa-target': target,
    onClick: () => onAction({ type: 'click', target }),
    onKeyDown: (e: KeyboardEvent) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault()
        onAction({ type: 'click', target })
      }
    },
    style: { cursor: 'pointer' },
  } as const
}

function Schematic({ state, onAction, highlightedTarget }: PracticeViewProps<KcState>) {
  const hasSym = (s: string) => state.symbols.includes(s as never)
  const pinEl = (p: Pin) => {
    const [x, y] = POS[p]
    const t = TARGET_OF_PIN[p]
    const pending = state.pending === p
    const hot = highlightedTarget === t
    return (
      <g key={p} {...svgButton(onAction, t)} aria-label={`${PIN_LABEL[p]}${pending ? ' (wire starts here)' : ''}`}>
        <circle cx={x} cy={y} r={11} fill="transparent" />
        <circle cx={x} cy={y} r={6} fill={pending ? '#ffb347' : '#fff'} stroke={hot ? '#56764B' : INK} strokeWidth={hot ? 3 : 1.5} />
      </g>
    )
  }
  return (
    <svg viewBox="0 0 600 300" className="h-full w-full" role="group" aria-label="Schematic sheet">
      <rect x="4" y="4" width="592" height="292" fill="#fbfaf3" stroke="#c9c4ad" />
      {state.wires.map(([a, b], i) => {
        const [x1, y1] = POS[a]
        const [x2, y2] = POS[b]
        const verticalFirst = !a.startsWith('r1')
        const d = verticalFirst ? `M${x1},${y1} L${x1},${y2} L${x2},${y2}` : `M${x1},${y1} L${x2},${y1} L${x2},${y2}`
        return <path key={i} d={d} fill="none" stroke={WIRE} strokeWidth="2" />
      })}
      {hasSym('battery') && (
        <g aria-label="BT1 battery, 3 V">
          <line x1="90" y1="120" x2="90" y2="160" stroke={INK} strokeWidth="1.5" />
          <line x1="70" y1="160" x2="110" y2="160" stroke={INK} strokeWidth="3" />
          <line x1="78" y1="172" x2="102" y2="172" stroke={INK} strokeWidth="3" />
          <line x1="70" y1="184" x2="110" y2="184" stroke={INK} strokeWidth="3" />
          <line x1="78" y1="196" x2="102" y2="196" stroke={INK} strokeWidth="3" />
          <line x1="90" y1="196" x2="90" y2="230" stroke={INK} strokeWidth="1.5" />
          <text x="118" y="170" fontSize="12" fill={INK}>BT1</text>
          <text x="118" y="185" fontSize="10" fill={INK}>3 V</text>
          <text x="72" y="140" fontSize="12" fill={INK}>+</text>
        </g>
      )}
      {hasSym('resistor') && (
        <g aria-label="R1 resistor, 220 ohms">
          <line x1="240" y1="70" x2="270" y2="70" stroke={INK} strokeWidth="1.5" />
          <rect x="270" y="60" width="60" height="20" fill="none" stroke={INK} strokeWidth="1.5" />
          <line x1="330" y1="70" x2="360" y2="70" stroke={INK} strokeWidth="1.5" />
          <text x="300" y="50" fontSize="12" textAnchor="middle" fill={INK}>R1 220Ω</text>
        </g>
      )}
      {hasSym('led') && (
        <g aria-label="D1 LED, anode at the top">
          <line x1="500" y1="120" x2="500" y2="160" stroke={INK} strokeWidth="1.5" />
          <path d="M485,160 L515,160 L500,185 Z" fill="none" stroke={INK} strokeWidth="1.5" />
          <line x1="485" y1="186" x2="515" y2="186" stroke={INK} strokeWidth="2" />
          <line x1="500" y1="186" x2="500" y2="230" stroke={INK} strokeWidth="1.5" />
          <path d="M520,165 l12,-8 M524,176 l12,-8" stroke={INK} strokeWidth="1.2" />
          <text x="524" y="200" fontSize="12" fill={INK}>D1</text>
          <text x="478" y="140" fontSize="10" fill={INK}>A</text>
          <text x="478" y="215" fontSize="10" fill={INK}>K</text>
        </g>
      )}
      {(['bt1-pos', 'bt1-neg'] as Pin[]).filter(() => hasSym('battery')).map(pinEl)}
      {(['r1-1', 'r1-2'] as Pin[]).filter(() => hasSym('resistor')).map(pinEl)}
      {(['d1-a', 'd1-k'] as Pin[]).filter(() => hasSym('led')).map(pinEl)}
      {state.symbols.length === 0 && (
        <text x="300" y="160" fontSize="14" textAnchor="middle" fill="#252923" opacity=".6">
          Empty sheet — use Add symbol to place parts.
        </text>
      )}
    </svg>
  )
}

const RATS: { id: 'a' | 'b' | 'c'; target: string; from: [number, number]; to: [number, number]; label: string }[] = [
  { id: 'a', target: KC_T.ratsA, from: [150, 110], to: [260, 110], label: 'BT1 + to R1' },
  { id: 'b', target: KC_T.ratsB, from: [330, 110], to: [440, 150], label: 'R1 to D1 anode' },
  { id: 'c', target: KC_T.ratsC, from: [440, 200], to: [150, 220], label: 'D1 cathode to BT1 −' },
]

function Pcb({ state, onAction, highlightedTarget }: PracticeViewProps<KcState>) {
  return (
    <svg viewBox="0 0 600 300" className="h-full w-full" role="group" aria-label="PCB layout">
      <rect x="4" y="4" width="592" height="292" fill="#1b2a1f" />
      {!state.pcbUpdated ? (
        <text x="300" y="155" fontSize="14" textAnchor="middle" fill="#cfd8c7">
          Empty board — Update PCB from schematic to bring the parts in.
        </text>
      ) : (
        <>
          <rect x="90" y="60" width="420" height="200" rx="6" fill="#244a2f" stroke="#e8d36a" strokeWidth="1.5" />
          {RATS.map((r) => {
            const routed = state.traces.includes(r.id)
            const hot = highlightedTarget === r.target
            return (
              <g key={r.id} {...svgButton(onAction, r.target)} aria-label={`${routed ? 'Routed trace' : 'Unrouted connection'}: ${r.label}`}>
                {/* A real hit area: a bare horizontal line has zero height and can't be measured or clicked reliably. */}
                <rect
                  x={Math.min(r.from[0], r.to[0]) - 8}
                  y={Math.min(r.from[1], r.to[1]) - 10}
                  width={Math.abs(r.to[0] - r.from[0]) + 16}
                  height={Math.abs(r.to[1] - r.from[1]) + 20}
                  fill="transparent"
                />
                <line
                  x1={r.from[0]}
                  y1={r.from[1]}
                  x2={r.to[0]}
                  y2={r.to[1]}
                  stroke={routed ? '#d08a4c' : hot ? '#ffffff' : '#9fd0ff'}
                  strokeWidth={routed ? 6 : hot ? 2 : 1}
                  strokeDasharray={routed ? undefined : '4 4'}
                  strokeLinecap="round"
                />
              </g>
            )
          })}
          <g aria-label={`BT1 battery holder`}>
            <rect x="110" y="95" width="45" height="140" rx="4" fill="none" stroke="#e6e6e6" strokeDasharray="3 3" />
            <rect x="140" y="102" width="16" height="16" fill="#d9b44a" />
            <rect x="140" y="212" width="16" height="16" fill="#d9b44a" />
            <text x="118" y="250" fontSize="10" fill="#e6e6e6">BT1</text>
          </g>
          <g aria-label={`R1 ${state.fpApplied.R1 ?? ''}`}>
            <rect x="255" y="102" width="12" height="16" fill="#d9b44a" />
            <rect x="322" y="102" width="12" height="16" fill="#d9b44a" />
            <text x="294" y="96" fontSize="10" textAnchor="middle" fill="#e6e6e6">R1 · {state.fpApplied.R1}</text>
          </g>
          <g aria-label={`D1 ${state.fpApplied.D1 ?? ''}`}>
            <circle cx="440" cy="150" r="8" fill="#d9b44a" />
            <rect x="432" y="192" width="16" height="16" fill="#d9b44a" />
            <circle cx="440" cy="175" r="22" fill="none" stroke="#e6e6e6" strokeDasharray="3 3" />
            <text x="470" y="178" fontSize="10" fill="#e6e6e6">D1 · {state.fpApplied.D1}</text>
          </g>
        </>
      )}
    </svg>
  )
}

export function KicadView(props: PracticeViewProps<KcState>) {
  const { state, onAction, highlightedTarget } = props
  const hl = (id: string) => ring(highlightedTarget === id)
  const click = (target: string) => () => onAction({ type: 'click', target })
  const report = state.view === 'schematic' ? state.erc : state.drc
  return (
    <SimFrame title="Practice EDA — blink.kicad_pro" note="simulated schematic and PCB editor, not affiliated with KiCad">
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex shrink-0 items-end justify-between border-b border-[#252923]/10 px-2">
          <div role="tablist" aria-label="Editor" className="flex">
            <button type="button" role="tab" aria-selected={state.view === 'schematic'} data-sherpa-target={KC_T.viewSch} onClick={click(KC_T.viewSch)} className={`${tabCls(state.view === 'schematic')} ${hl(KC_T.viewSch)}`}>
              Schematic Editor
            </button>
            <button type="button" role="tab" aria-selected={state.view === 'pcb'} data-sherpa-target={KC_T.viewPcb} onClick={click(KC_T.viewPcb)} className={`${tabCls(state.view === 'pcb')} ${hl(KC_T.viewPcb)}`}>
              PCB Editor
            </button>
          </div>
          <div className="flex items-center gap-1.5 py-1.5">
            {state.view === 'schematic' ? (
              <>
                <button type="button" aria-expanded={state.libraryOpen} data-sherpa-target={KC_T.addSymbol} onClick={click(KC_T.addSymbol)} className={`${btn} ${hl(KC_T.addSymbol)}`}>
                  ＋ Add symbol
                </button>
                <button type="button" aria-pressed={state.wireTool} data-sherpa-target={KC_T.wire} onClick={click(KC_T.wire)} className={`${btn} ${state.wireTool ? 'bg-[#CEDCC5]' : ''} ${hl(KC_T.wire)}`}>
                  ⟋ Wire {state.wireTool ? '(on)' : ''}
                </button>
                <button type="button" data-sherpa-target={KC_T.erc} onClick={click(KC_T.erc)} className={`${btn} ${hl(KC_T.erc)}`}>
                  ⚑ ERC
                </button>
                <button type="button" aria-expanded={state.fpOpen} data-sherpa-target={KC_T.footprints} onClick={click(KC_T.footprints)} className={`${btn} ${hl(KC_T.footprints)}`}>
                  ▦ Assign footprints
                </button>
              </>
            ) : (
              <>
                <button type="button" data-sherpa-target={KC_T.pcbUpdate} onClick={click(KC_T.pcbUpdate)} className={`${btn} ${hl(KC_T.pcbUpdate)}`}>
                  ⟳ Update PCB from schematic
                </button>
                <button type="button" data-sherpa-target={KC_T.drc} onClick={click(KC_T.drc)} className={`${btn} ${hl(KC_T.drc)}`}>
                  ⚑ DRC
                </button>
              </>
            )}
          </div>
        </div>
        <div className="relative min-h-0 flex-1 p-2">
          {state.view === 'schematic' ? <Schematic {...props} /> : <Pcb {...props} />}
          {state.view === 'schematic' && state.libraryOpen && (
            <div className="absolute top-2 right-2 w-56 rounded-md border border-[#252923]/15 bg-white p-2 shadow-lg" role="dialog" aria-label="Choose a symbol">
              <p className="mb-1 text-[11px] font-semibold">Choose a symbol</p>
              {[
                [KC_T.libBattery, 'Battery', 'BT1 · 3 V cell'],
                [KC_T.libResistor, 'Resistor', 'R1 · 220 Ω'],
                [KC_T.libLed, 'LED', 'D1 · red LED'],
              ].map(([t, name, sub]) => (
                <button key={t} type="button" data-sherpa-target={t} onClick={click(t)} className={`flex w-full cursor-pointer items-baseline justify-between rounded px-2 py-1 text-left text-xs hover:bg-[#F4F2EC] ${hl(t)}`}>
                  <span className="font-medium">{name}</span>
                  <span className="text-[11px] text-[#252923]/75">{sub}</span>
                </button>
              ))}
            </div>
          )}
          {state.view === 'schematic' && state.fpOpen && (
            <div className="absolute inset-x-6 top-4 rounded-md border border-[#252923]/15 bg-white p-3 shadow-lg" role="dialog" aria-label="Assign footprints">
              <p className="text-xs font-semibold">Assign footprints</p>
              <p className="mb-2 text-[11px] text-[#252923]/75">A footprint is the copper pattern a part is soldered to. Pick a row, then a footprint.</p>
              <div className="flex gap-3">
                <table className="w-1/2 text-left text-xs">
                  <tbody>
                    <tr className="border-b border-[#252923]/10">
                      <td className="py-1 pr-2 text-[#252923]/75">BT1</td>
                      <td className="py-1 font-mono text-[11px]">Battery_Holder_1xCR2032</td>
                    </tr>
                    {(['R1', 'D1'] as const).map((row) => {
                      const t = row === 'R1' ? KC_T.fpRowR1 : KC_T.fpRowD1
                      return (
                        <tr key={row}>
                          <td colSpan={2}>
                            <button type="button" data-sherpa-target={t} aria-pressed={state.fpRow === row} onClick={click(t)} className={`flex w-full cursor-pointer justify-between rounded px-1 py-1 text-left hover:bg-[#F4F2EC] ${state.fpRow === row ? 'bg-[#CEDCC5]' : ''} ${hl(t)}`}>
                              <span>{row}</span>
                              <span className="font-mono text-[11px]">{state.fpDraft[row] ?? '— not assigned —'}</span>
                            </button>
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
                <div className="w-1/2">
                  <p className="mb-1 text-[11px] text-[#252923]/75">{state.fpRow ? `Footprints for ${state.fpRow}` : 'Select R1 or D1'}</p>
                  {Object.entries(FP_OPTIONS)
                    .filter(([, o]) => o.row === state.fpRow)
                    .map(([t, o]) => (
                      <button key={t} type="button" data-sherpa-target={t} onClick={click(t)} className={`block w-full cursor-pointer rounded px-2 py-1 text-left font-mono text-[11px] hover:bg-[#F4F2EC] ${state.fpDraft[o.row] === o.name ? 'bg-[#CEDCC5]' : ''} ${hl(t)}`}>
                        {o.name}
                      </button>
                    ))}
                </div>
              </div>
              <div className="mt-2 flex justify-end">
                <button type="button" data-sherpa-target={KC_T.fpApply} onClick={click(KC_T.fpApply)} className={`${primary} ${hl(KC_T.fpApply)}`}>
                  Apply, save and close
                </button>
              </div>
            </div>
          )}
        </div>
        <div data-sherpa-reveal="report" className="shrink-0 border-t border-[#252923]/10 bg-[#FAF9F5] px-3 py-1.5 text-xs" role="status" aria-live="polite">
          <span className="font-semibold">{state.view === 'schematic' ? 'Electrical rules check' : 'Design rules check'}: </span>
          {report.status === 'none' ? (
            <span className="text-[#252923]/75">not run since your last change.</span>
          ) : (
            <span className={report.status === 'pass' ? 'text-[#2f6b3a]' : 'text-[#9a3412]'}>{report.messages.join(' · ')}</span>
          )}
          {state.view === 'schematic' && state.wireTool && (
            <span className="ml-2 text-[#252923]/75">{state.pending ? `Wire from ${PIN_LABEL[state.pending]} — click the pin to connect it to.` : 'Wire tool: click a pin to start.'}</span>
          )}
        </div>
      </div>
    </SimFrame>
  )
}
