import { useMemo, useState } from 'react'
import { BoolSyntaxError, evaluate, format, minterms, parseBoolean, truthTable, variablesOf, working, type Expr } from './boolean'
import { BitPicker, Verdict, btnPrimary, btnSecondary } from './PracticeKit'

const EXAMPLES = ["A·B + C'", '(A + B)·C', 'A ⊕ B', "(A·B)'", "A'·B + A·B'"]

/**
 * Boolean algebra calculator. Learners predict before they see: the output for the chosen
 * inputs and the truth table's output column stay hidden until the learner commits an answer.
 */
export function BooleanCalculator({ onSolve }: { onSolve: (part: 'predict' | 'table') => void }) {
  const [src, setSrc] = useState("A·B + C'")
  const parsed = useMemo((): { expr: Expr; vars: string[] } | { error: BoolSyntaxError } => {
    try {
      const expr = parseBoolean(src)
      return { expr, vars: variablesOf(expr) }
    } catch (e) {
      return { error: e instanceof BoolSyntaxError ? e : new BoolSyntaxError('That expression couldn’t be read.', 0) }
    }
  }, [src])
  const [env, setEnv] = useState<Record<string, 0 | 1>>({ A: 1, B: 0, C: 0, D: 0, E: 0, F: 0 })
  const [guess, setGuess] = useState<0 | 1 | null>(null)
  const [checked, setChecked] = useState<{ key: string; ok: boolean } | null>(null)
  const [tableGuess, setTableGuess] = useState<Record<string, (0 | 1 | null)[]>>({})
  const [tableChecked, setTableChecked] = useState<string | null>(null)
  const [showWork, setShowWork] = useState(false)

  const ok = 'expr' in parsed
  const key = ok ? `${format(parsed.expr)}|${parsed.vars.map((v) => env[v]).join('')}` : ''
  const rows = ok ? truthTable(parsed.expr, parsed.vars) : []
  const tKey = ok ? format(parsed.expr) : ''
  const tg = tableGuess[tKey] ?? rows.map(() => null)
  const tableDone = tableChecked === tKey
  const tableAllRight = tableDone && rows.every((r, i) => tg[i] === r.output)

  const reset = () => {
    setGuess(null)
    setChecked(null)
    setShowWork(false)
  }

  return (
    <div className="space-y-6">
      <div>
        <label htmlFor="bool-expr" className="text-sm font-medium">
          Expression
        </label>
        <input
          id="bool-expr"
          value={src}
          onChange={(e) => {
            setSrc(e.target.value)
            reset()
          }}
          spellCheck={false}
          autoComplete="off"
          aria-describedby="bool-expr-help bool-expr-read"
          className="mt-1 block w-full rounded-md border border-[var(--ink)]/25 bg-[var(--paper)] px-3 py-2 font-mono text-lg focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
        />
        <p id="bool-expr-help" className="mt-1 text-xs text-[var(--ink)]/70">
          Variables A–F. NOT: <code>A′</code> <code>!A</code> · AND: <code>A·B</code> <code>AB</code> <code>A&amp;B</code> · OR: <code>A+B</code> · XOR: <code>A^B</code> · also NAND, NOR, XNOR.
        </p>
        <div className="mt-2 flex flex-wrap gap-2">
          {EXAMPLES.map((ex) => (
            <button key={ex} type="button" onClick={() => (setSrc(ex), reset())} className="cursor-pointer rounded-full border border-[var(--ink)]/20 px-2.5 py-0.5 font-mono text-xs hover:bg-[var(--paper)]">
              {ex}
            </button>
          ))}
        </div>
        <p id="bool-expr-read" className="mt-3 text-sm" aria-live="polite">
          {ok ? (
            <>
              Read as <span className="font-mono font-semibold">{format(parsed.expr)}</span> · {parsed.vars.length} {parsed.vars.length === 1 ? 'variable' : 'variables'}, {rows.length} rows
            </>
          ) : (
            <span className="text-[#b4532a]">
              {parsed.error.message} {src.length > 0 && <span className="text-[var(--ink)]/75">(at character {parsed.error.position + 1})</span>}
            </span>
          )}
        </p>
      </div>

      {ok && (
        <div className="grid gap-6 lg:grid-cols-2">
          <div className="rounded-xl border border-[var(--ink)]/12 p-4">
            <h3 className="font-medium">1. Predict one output</h3>
            <p className="mt-1 text-sm text-[var(--ink)]/75">Set the inputs, work out the output yourself, then check.</p>
            <div className="mt-3 flex flex-wrap gap-4">
              {parsed.vars.map((v) => (
                <div key={v} className="flex items-center gap-2">
                  <span className="font-mono font-semibold">{v} =</span>
                  <BitPicker label={`Input ${v}`} value={env[v] ?? 0} onChange={(b) => (setEnv((e) => ({ ...e, [v]: b })), reset())} />
                </div>
              ))}
            </div>
            <div className="mt-4 flex items-center gap-3">
              <span className="text-sm font-medium">Your answer:</span>
              <BitPicker label="Your predicted output" value={guess} onChange={setGuess} />
              <button
                type="button"
                className={btnPrimary}
                disabled={guess === null}
                onClick={() => {
                  const right = guess === evaluate(parsed.expr, env)
                  setChecked({ key, ok: right })
                  if (right) onSolve('predict')
                }}
              >
                Check
              </button>
            </div>
            {checked?.key === key && (
              <>
                <Verdict ok={checked.ok}>
                  {format(parsed.expr)} = {evaluate(parsed.expr, env)} when {parsed.vars.map((v) => `${v}=${env[v]}`).join(', ')}.
                  {!checked.ok && ' Work through it one operator at a time.'}
                </Verdict>
                <button type="button" onClick={() => setShowWork((s) => !s)} className="mt-2 cursor-pointer text-sm font-medium text-[var(--accent-strong)] underline underline-offset-2">
                  {showWork ? 'Hide working' : 'Show working'}
                </button>
                {showWork && (
                  <ol className="mt-2 space-y-1 font-mono text-sm">
                    {working(parsed.expr, env).map((s, i) => (
                      <li key={i}>
                        {s.text} = <strong>{s.value}</strong>
                      </li>
                    ))}
                  </ol>
                )}
              </>
            )}
          </div>

          <div className="rounded-xl border border-[var(--ink)]/12 p-4">
            <h3 className="font-medium">2. Complete the truth table</h3>
            <p className="mt-1 text-sm text-[var(--ink)]/75">Fill in every output, then check the whole table.</p>
            {rows.length > 16 ? (
              <p className="mt-3 text-sm">Truth tables are limited to 4 variables (16 rows) here.</p>
            ) : (
              <table className="mt-3 w-full border-collapse text-center font-mono text-sm">
                <thead>
                  <tr className="border-b border-[var(--ink)]/15">
                    {parsed.vars.map((v) => (
                      <th key={v} scope="col" className="py-1 font-semibold">
                        {v}
                      </th>
                    ))}
                    <th scope="col" className="py-1 font-semibold">
                      Output
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, i) => {
                    const wrong = tableDone && tg[i] !== r.output
                    return (
                      <tr key={i} className={`border-b border-[var(--ink)]/8 ${wrong ? 'bg-[#b4532a]/10' : ''}`}>
                        {parsed.vars.map((v) => (
                          <td key={v} className="py-1">
                            {r.inputs[v]}
                          </td>
                        ))}
                        <td className="py-1">
                          <BitPicker
                            label={`Output for row ${i + 1}`}
                            value={tg[i] ?? null}
                            onChange={(b) => {
                              setTableGuess((all) => ({ ...all, [tKey]: tg.map((x, j) => (j === i ? b : x)) }))
                              setTableChecked(null)
                            }}
                          />
                        </td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            )}
            {rows.length <= 16 && (
              <div className="mt-3 flex gap-2">
                <button
                  type="button"
                  className={btnPrimary}
                  disabled={tg.some((x) => x === null)}
                  onClick={() => {
                    setTableChecked(tKey)
                    if (rows.every((r, i) => tg[i] === r.output)) onSolve('table')
                  }}
                >
                  Check table
                </button>
                <button type="button" className={btnSecondary} onClick={() => (setTableGuess((all) => ({ ...all, [tKey]: rows.map(() => null) })), setTableChecked(null))}>
                  Clear
                </button>
              </div>
            )}
            {tableDone && (
              <Verdict ok={tableAllRight}>
                {tableAllRight
                  ? `Output is 1 for rows ${minterms(rows).map((m) => m + 1).join(', ') || 'none'} (minterms ${minterms(rows).join(', ') || 'none'}).`
                  : `${rows.filter((r, i) => tg[i] !== r.output).length} highlighted ${rows.filter((r, i) => tg[i] !== r.output).length === 1 ? 'row is' : 'rows are'} wrong. Use “Predict one output” with those inputs and “Show working” to see why.`}
              </Verdict>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
