import { OCTAVE_T } from '@sherpa/shared'
import { Terminal } from '../practice/Terminal'
import type { PracticeViewProps } from '../practice/types'
import { Panel, SimFrame } from '../practice/ui'
import { isText } from './octaveLang'
import { PROMPT, type Figure, type OctaveState } from './octaveModel'

function Plot({ fig }: { fig: Figure }) {
  const W = 320
  const H = 200
  const P = 30
  const xs = fig.x
  const ys = fig.y
  if (!xs.length) return <p className="p-3 text-xs text-[#252923]/75">Empty figure. Use plot(x, y).</p>
  const [x0, x1] = [Math.min(...xs), Math.max(...xs)]
  const [y0, y1] = [Math.min(...ys), Math.max(...ys)]
  const sx = (x: number) => P + ((x - x0) / (x1 - x0 || 1)) * (W - 2 * P)
  const sy = (y: number) => H - P - ((y - y0) / (y1 - y0 || 1)) * (H - 2 * P)
  const pts = xs.map((x, i) => `${sx(x).toFixed(1)},${sy(ys[i]).toFixed(1)}`).join(' ')
  return (
    <svg viewBox={`0 0 ${W} ${H + 16}`} className="w-full" role="img" aria-label={`Plot of ${xs.length} points${fig.title ? `: ${fig.title}` : ''}`}>
      <rect x={P} y={P - 10} width={W - 2 * P} height={H - 2 * P + 10} fill="#fff" stroke="#252923" strokeOpacity=".3" />
      {fig.grid &&
        [0.25, 0.5, 0.75].map((f) => (
          <g key={f} stroke="#252923" strokeOpacity=".12">
            <line x1={P + f * (W - 2 * P)} x2={P + f * (W - 2 * P)} y1={P - 10} y2={H - P} />
            <line x1={P} x2={W - P} y1={P - 10 + f * (H - 2 * P + 10)} y2={P - 10 + f * (H - 2 * P + 10)} />
          </g>
        ))}
      <polyline points={pts} fill="none" stroke="#2f5d8a" strokeWidth="1.8" />
      <text x={P} y={H - P + 12} fontSize="9" fill="#252923">{+x0.toFixed(2)}</text>
      <text x={W - P} y={H - P + 12} fontSize="9" textAnchor="end" fill="#252923">{+x1.toFixed(2)}</text>
      <text x={P - 4} y={sy(y1) + 3} fontSize="9" textAnchor="end" fill="#252923">{+y1.toFixed(2)}</text>
      <text x={P - 4} y={sy(y0) + 3} fontSize="9" textAnchor="end" fill="#252923">{+y0.toFixed(2)}</text>
      {fig.title && <text x={W / 2} y={12} fontSize="11" fontWeight="600" textAnchor="middle" fill="#252923">{fig.title}</text>}
      {fig.xlabel && <text x={W / 2} y={H + 10} fontSize="10" textAnchor="middle" fill="#252923">{fig.xlabel}</text>}
      {fig.ylabel && <text x={10} y={H / 2} fontSize="10" textAnchor="middle" fill="#252923" transform={`rotate(-90 10 ${H / 2})`}>{fig.ylabel}</text>}
    </svg>
  )
}

export function OctaveView({ state, onAction, highlightedTarget }: PracticeViewProps<OctaveState>) {
  return (
    <SimFrame title="Command Window" note="practice MATLAB/Octave subset: simulated, nothing runs on your computer">
      <Terminal
        term={state.term}
        prompt={PROMPT}
        target={OCTAVE_T.input}
        label="Command Window"
        onAction={onAction}
        highlighted={highlightedTarget === OCTAVE_T.input}
        placeholder="type a command, e.g. a = 5"
      />
      <div className="flex w-72 shrink-0 flex-col border-l border-[#252923]/10 lg:w-80">
        <div data-sherpa-target={OCTAVE_T.workspace} data-sherpa-reveal="workspace" className="flex min-h-0 flex-1 flex-col">
          <Panel title="Workspace">
            {state.vars.length === 0 ? (
              <p className="p-3 text-xs text-[#252923]/75">No variables yet.</p>
            ) : (
              <table className="w-full text-left font-mono text-[12px]">
                <thead>
                  <tr className="text-[#252923]/75">
                    <th className="px-3 py-1 font-medium">Name</th>
                    <th className="px-2 py-1 font-medium">Size</th>
                    <th className="px-2 py-1 font-medium">Value</th>
                  </tr>
                </thead>
                <tbody>
                  {state.vars.map(([n, v]) => (
                    <tr key={n} className="border-t border-[#252923]/5">
                      <td className="px-3 py-1">{n}</td>
                      <td className="px-2 py-1">{isText(v) ? `1x${v.text.length}` : `${v.rows}x${v.cols}`}</td>
                      <td className="max-w-[9rem] truncate px-2 py-1">
                        {isText(v) ? `'${v.text}'` : v.data.length === 1 ? +v.data[0].toFixed(4) : `[${v.data.slice(0, 4).map((x) => +x.toFixed(2)).join(' ')}${v.data.length > 4 ? ' …' : ''}]`}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </Panel>
        </div>
        <div data-sherpa-target={OCTAVE_T.figure} data-sherpa-reveal="figure" className="flex min-h-0 flex-1 flex-col border-t border-[#252923]/10">
          <Panel title="Figure 1">{state.figure ? <Plot fig={state.figure} /> : <p className="p-3 text-xs text-[#252923]/75">No figure open. plot(x, y) draws one here.</p>}</Panel>
        </div>
      </div>
    </SimFrame>
  )
}
