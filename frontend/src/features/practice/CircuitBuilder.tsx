import { useState } from 'react'
import type { BinOp } from './boolean'
import { GATE_CHOICES, checkCircuit, rowInputs, simulate, type Choice, type CircuitSpec } from './circuits'
import { GatePath } from './GateSymbol'
import { ProgressiveHints, Verdict, btnPrimary } from './PracticeKit'

/**
 * Wiring diagram with a gate picker in each slot. The learner's circuit is only compared with the
 * target when they press "Test circuit", and the result names the rows that don't match.
 */
export function CircuitBuilder({ spec, onSolved }: { spec: CircuitSpec; onSolved: () => void }) {
  const [choice, setChoice] = useState<Choice>({})
  const [tested, setTested] = useState<ReturnType<typeof checkCircuit> | null>(null)
  const [hintsUsed, setHintsUsed] = useState(0)
  const n = 1 << spec.inputs.length
  const sim = tested ? simulate(spec, choice) : null

  return (
    <div className="grid gap-6 lg:grid-cols-[1.1fr_1fr]">
      <div>
        <p className="font-medium">{spec.goal}</p>
        <Diagram spec={spec} choice={choice} />
        <div className="mt-4 grid gap-3 sm:grid-cols-2">
          {spec.slots.map((s) => (
            <label key={s.id} className="flex items-center justify-between gap-3 rounded-lg border border-[var(--ink)]/12 px-3 py-2 text-sm">
              <span>
                <span className="font-medium">{s.label}</span>
                <span className="block text-xs text-[var(--ink)]/75">
                  inputs: {s.inputs.map((x) => spec.slots.find((y) => y.id === x)?.label ?? x).join(', ')}
                </span>
              </span>
              <select
                value={choice[s.id] ?? ''}
                onChange={(e) => {
                  setChoice((c) => ({ ...c, [s.id]: (e.target.value || undefined) as BinOp | undefined }))
                  setTested(null)
                }}
                className="rounded-md border border-[var(--ink)]/25 bg-[var(--paper)] px-2 py-1 font-mono"
              >
                <option value="">choose…</option>
                {GATE_CHOICES.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
        <button
          type="button"
          className={`${btnPrimary} mt-4`}
          disabled={!spec.slots.every((s) => choice[s.id])}
          onClick={() => {
            const r = checkCircuit(spec, choice)
            setTested(r)
            if (r.correct) onSolved()
          }}
        >
          Test circuit
        </button>
        {tested && (
          <Verdict ok={tested.correct}>
            {tested.correct
              ? 'Your circuit matches the target on every row.'
              : `${tested.wrongRows.length} of ${n} rows don’t match (highlighted). Look at what those rows have in common.`}
          </Verdict>
        )}
        <ProgressiveHints hints={spec.hints} used={hintsUsed} onMore={() => setHintsUsed((h) => h + 1)} />
      </div>
      <div>
        <table className="w-full border-collapse text-center font-mono text-sm">
          <caption className="mb-2 text-left font-sans text-sm font-medium">Target truth table{sim ? ' and your circuit' : ''}</caption>
          <thead>
            <tr className="border-b border-[var(--ink)]/15">
              {spec.inputs.map((x) => (
                <th key={x} scope="col" className="py-1">
                  {x}
                </th>
              ))}
              {spec.outputs.map((o) => (
                <th key={o.name} scope="col" className="py-1">
                  {o.name}
                </th>
              ))}
              {sim && spec.outputs.map((o) => <th key={`y-${o.name}`} scope="col" className="py-1 font-sans text-xs font-medium">your {o.name}</th>)}
            </tr>
          </thead>
          <tbody>
            {Array.from({ length: n }, (_, m) => {
              const env = rowInputs(spec.inputs, m)
              const bad = tested?.wrongRows.includes(m)
              return (
                <tr key={m} className={`border-b border-[var(--ink)]/8 ${bad ? 'bg-[#b4532a]/10' : ''}`}>
                  {spec.inputs.map((x) => (
                    <td key={x} className="py-1">
                      {env[x]}
                    </td>
                  ))}
                  {spec.outputs.map((o) => (
                    <td key={o.name} className="py-1 font-semibold">
                      {spec.expected[o.name]![m]}
                    </td>
                  ))}
                  {sim && spec.outputs.map((o) => <td key={`y-${o.name}`} className="py-1">{sim[o.name]![m] ?? '–'}</td>)}
                </tr>
              )
            })}
          </tbody>
        </table>
      </div>
    </div>
  )
}

/** Simple left-to-right schematic: inputs, slots in columns by depth, outputs. */
function Diagram({ spec, choice }: { spec: CircuitSpec; choice: Choice }) {
  const depth: Record<string, number> = Object.fromEntries(spec.inputs.map((x) => [x, 0]))
  for (const s of spec.slots) depth[s.id] = Math.max(...s.inputs.map((x) => depth[x] ?? 0)) + 1
  const cols = Math.max(...spec.slots.map((s) => depth[s.id]!))
  const colX = (d: number) => 30 + d * 130
  const W = colX(cols) + 120
  const byCol: Record<number, string[]> = {}
  spec.slots.forEach((s) => (byCol[depth[s.id]!] ??= []).push(s.id))
  const H = Math.max(spec.inputs.length, ...Object.values(byCol).map((c) => c.length)) * 84 + 30
  const pos: Record<string, { x: number; y: number }> = {}
  spec.inputs.forEach((x, i) => (pos[x] = { x: 24, y: ((i + 0.5) * H) / spec.inputs.length }))
  for (const [d, ids] of Object.entries(byCol)) ids.forEach((id, i) => (pos[id] = { x: colX(Number(d)), y: ((i + 0.5) * H) / ids.length }))

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="mt-3 w-full max-w-xl text-[var(--ink)]" role="img" aria-label={`Circuit diagram for ${spec.title}`}>
      {spec.slots.map((s) =>
        s.inputs.map((src, k) => {
          const from = pos[src]!
          const to = pos[s.id]!
          const fx = spec.inputs.includes(src) ? from.x + 8 : from.x + 60
          const ty = to.y - 20 + (k === 0 ? 12 : 28)
          // Turn just before the target gate, so a wire never runs through an earlier gate.
          const mid = to.x - 12 - k * 8
          return <path key={`${s.id}-${k}`} d={`M${fx} ${from.y} H${mid} V${ty} H${to.x + 4}`} fill="none" stroke="currentColor" strokeOpacity="0.55" strokeWidth="1.4" />
        }),
      )}
      {spec.inputs.map((x) => (
        <g key={x}>
          <circle cx={pos[x]!.x} cy={pos[x]!.y} r="4" fill="currentColor" />
          <text x={pos[x]!.x - 6} y={pos[x]!.y - 9} fontSize="12" fontWeight="600" fill="currentColor">
            {x}
          </text>
        </g>
      ))}
      {spec.slots.map((s) => (
        <g key={s.id} transform={`translate(${pos[s.id]!.x} ${pos[s.id]!.y - 20})`}>
          <GatePath op={choice[s.id] ?? null} />
          <text x="28" y="54" fontSize="10" textAnchor="middle" fill="currentColor" opacity="0.75">
            {choice[s.id] ?? s.label}
          </text>
        </g>
      ))}
      {spec.outputs.map((o) => {
        const p = pos[o.from]!
        return (
          <g key={o.name}>
            <line x1={p.x + 60} y1={p.y} x2={p.x + 76} y2={p.y} stroke="currentColor" strokeWidth="1.4" />
            <text x={p.x + 79} y={p.y + 4} fontSize="12" fontWeight="600" fill="currentColor">
              {o.name}
            </text>
          </g>
        )
      })}
    </svg>
  )
}
