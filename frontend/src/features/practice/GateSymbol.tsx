import type { BinOp } from './boolean'

/** Standard (ANSI) gate shapes, drawn 60 × 40 with inputs at y=12 and y=28 and the output at x=60. */
export function GatePath({ op }: { op: BinOp | 'NOT' | null }) {
  const bubble = op === 'NAND' || op === 'NOR' || op === 'XNOR' || op === 'NOT'
  const body =
    op === 'AND' || op === 'NAND' ? (
      <path d="M10 4h18a16 16 0 0 1 0 32H10Z" />
    ) : op === 'OR' || op === 'NOR' || op === 'XOR' || op === 'XNOR' ? (
      <path d="M8 4c18 0 30 6 40 16-10 10-22 16-40 16 6-10 6-22 0-32Z" />
    ) : op === 'NOT' ? (
      <path d="M12 6v28l30-14Z" />
    ) : (
      <rect x="10" y="4" width="36" height="32" rx="4" strokeDasharray="4 3" />
    )
  return (
    <g fill="var(--surface)" stroke="currentColor" strokeWidth="1.8" strokeLinejoin="round">
      {body}
      {(op === 'XOR' || op === 'XNOR') && <path d="M3 4c6 10 6 22 0 32" fill="none" />}
      {bubble && <circle cx={op === 'NOT' ? 46 : op === 'NAND' ? 48 : 52} cy="20" r="3.5" />}
    </g>
  )
}

/** One gate with labelled input values, for the prediction exercises. */
export function GateFigure({ op, a, b, outLabel = '?' }: { op: BinOp | 'NOT'; a: 0 | 1; b?: 0 | 1; outLabel?: string }) {
  return (
    <svg viewBox="0 0 120 50" width="180" height="75" role="img" aria-label={`${op} gate with inputs ${a}${b !== undefined ? ` and ${b}` : ''}`} className="text-[var(--ink)]">
      <g stroke="currentColor" strokeWidth="1.6">
        {op === 'NOT' ? <line x1="8" y1="25" x2="42" y2="25" /> : (
          <>
            <line x1="8" y1="17" x2="44" y2="17" />
            <line x1="8" y1="33" x2="44" y2="33" />
          </>
        )}
        <line x1="90" y1="25" x2="106" y2="25" />
      </g>
      <text x="2" y={op === 'NOT' ? 29 : 21} fontSize="10" fill="currentColor">{a}</text>
      {b !== undefined && op !== 'NOT' && <text x="2" y="37" fontSize="10" fill="currentColor">{b}</text>}
      <g transform="translate(32 5)">
        <GatePath op={op} />
      </g>
      <text x="108" y="29" fontSize="11" fontWeight="600" fill="currentColor">{outLabel}</text>
      <text x="58" y="29" fontSize="7" textAnchor="middle" fill="currentColor" opacity="0.7">{op}</text>
    </svg>
  )
}
