import { useState } from 'react'
import { applyOp, format, parseBoolean, truthTable, variablesOf, working, type BinOp } from './boolean'
import { rippleAdd } from './circuits'
import { GateFigure } from './GateSymbol'
import { BitPicker, Verdict, btnPrimary, btnSecondary } from './PracticeKit'

const RULE: Record<BinOp | 'NOT', string> = {
  AND: 'AND outputs 1 only when both inputs are 1.',
  OR: 'OR outputs 1 when at least one input is 1.',
  XOR: 'XOR outputs 1 when the inputs are different.',
  NAND: 'NAND is AND followed by NOT: it outputs 0 only when both inputs are 1.',
  NOR: 'NOR is OR followed by NOT: it outputs 1 only when both inputs are 0.',
  XNOR: 'XNOR outputs 1 when the inputs are the same.',
  NOT: 'NOT flips its input.',
}

type Question =
  | { kind: 'gate'; op: BinOp | 'NOT'; a: 0 | 1; b?: 0 | 1 }
  | { kind: 'expr'; expr: string; env: Record<string, 0 | 1> }

/** Fixed question order so every learner gets the same, reviewable set. */
const QUESTIONS: Question[] = [
  { kind: 'gate', op: 'AND', a: 1, b: 1 },
  { kind: 'gate', op: 'AND', a: 1, b: 0 },
  { kind: 'gate', op: 'OR', a: 0, b: 1 },
  { kind: 'gate', op: 'NOT', a: 1 },
  { kind: 'gate', op: 'NOR', a: 0, b: 0 },
  { kind: 'gate', op: 'XOR', a: 1, b: 1 },
  { kind: 'gate', op: 'NAND', a: 1, b: 1 },
  { kind: 'expr', expr: '(A·B) + C', env: { A: 0, B: 1, C: 1 } },
  { kind: 'expr', expr: '(A ⊕ B)·C', env: { A: 1, B: 1, C: 1 } },
  { kind: 'expr', expr: "(A + B)'·C", env: { A: 0, B: 0, C: 1 } },
]

function answerOf(q: Question): 0 | 1 {
  if (q.kind === 'gate') return q.op === 'NOT' ? ((1 - q.a) as 0 | 1) : applyOp(q.op, q.a, q.b ?? 0)
  const e = parseBoolean(q.expr)
  return working(e, q.env).at(-1)?.value ?? 0
}

function explain(q: Question): string {
  if (q.kind === 'gate') return `${RULE[q.op]} Inputs ${q.a}${q.b !== undefined ? ` and ${q.b}` : ''} give ${answerOf(q)}.`
  const steps = working(parseBoolean(q.expr), q.env)
  return `Work from the inside out: ${steps.map((s) => `${s.text} = ${s.value}`).join(', then ')}.`
}

export function PredictOutputSet({ onComplete }: { onComplete: () => void }) {
  const [answers, setAnswers] = useState<(0 | 1 | null)[]>(QUESTIONS.map(() => null))
  const [checked, setChecked] = useState<boolean[]>(QUESTIONS.map(() => false))
  const right = QUESTIONS.map((q, i) => checked[i] && answers[i] === answerOf(q))
  const score = right.filter(Boolean).length

  return (
    <div>
      <p className="text-sm font-medium" aria-live="polite">
        {score} of {QUESTIONS.length} correct
      </p>
      <ol className="mt-3 grid gap-4 md:grid-cols-2">
        {QUESTIONS.map((q, i) => (
          <li key={i} className="rounded-xl border border-[var(--ink)]/12 p-4">
            <p className="text-xs font-semibold text-[var(--ink)]/75">Question {i + 1}</p>
            {q.kind === 'gate' ? (
              <GateFigure op={q.op} a={q.a} b={q.b} />
            ) : (
              <p className="my-3 font-mono text-lg">
                {q.expr} <span className="text-sm text-[var(--ink)]/70">with {Object.entries(q.env).map(([k, v]) => `${k}=${v}`).join(', ')}</span>
              </p>
            )}
            <div className="flex items-center gap-3">
              <span className="text-sm">Output:</span>
              <BitPicker
                label={`Your answer for question ${i + 1}`}
                value={answers[i] ?? null}
                onChange={(v) => {
                  setAnswers((a) => a.map((x, j) => (j === i ? v : x)))
                  setChecked((c) => c.map((x, j) => (j === i ? false : x)))
                }}
              />
              <button
                type="button"
                className={btnSecondary}
                disabled={answers[i] === null}
                onClick={() => {
                  const next = checked.map((x, j) => (j === i ? true : x))
                  setChecked(next)
                  const allRight = QUESTIONS.every((qq, j) => (j === i ? answers[i] === answerOf(q) : next[j] && answers[j] === answerOf(qq)))
                  if (allRight) onComplete()
                }}
              >
                Check
              </button>
            </div>
            {checked[i] && <Verdict ok={right[i]!}>{explain(q)}</Verdict>}
          </li>
        ))}
      </ol>
    </div>
  )
}

const TABLE_EXPRESSIONS = ['A ⊕ B', "(A + B)'", "A'·B + A·B'", 'A·B + C', "(A + B)·C'"]

export function ExpressionTableSet({ onComplete }: { onComplete: () => void }) {
  const [idx, setIdx] = useState(0)
  const [solved, setSolved] = useState<boolean[]>(TABLE_EXPRESSIONS.map(() => false))
  const [guess, setGuess] = useState<(0 | 1 | null)[][]>(TABLE_EXPRESSIONS.map((s) => truthTable(parseBoolean(s)).map(() => null)))
  const [checked, setChecked] = useState(false)
  const expr = parseBoolean(TABLE_EXPRESSIONS[idx]!)
  const vars = variablesOf(expr)
  const rows = truthTable(expr, vars)
  const g = guess[idx]!
  const wrong = rows.map((r, i) => g[i] !== r.output)
  const allRight = checked && !wrong.some(Boolean)

  return (
    <div>
      <div role="tablist" aria-label="Expressions" className="flex flex-wrap gap-2">
        {TABLE_EXPRESSIONS.map((s, i) => (
          <button
            key={s}
            role="tab"
            aria-selected={i === idx}
            type="button"
            onClick={() => (setIdx(i), setChecked(false))}
            className={`cursor-pointer rounded-full border px-3 py-1 font-mono text-sm ${i === idx ? 'border-[var(--ink)] bg-[var(--ink)] text-[var(--paper)]' : 'border-[var(--ink)]/20 hover:bg-[var(--paper)]'}`}
          >
            {solved[i] ? '✓ ' : ''}
            {s}
          </button>
        ))}
      </div>
      <p className="mt-4">
        Fill in the output of <span className="font-mono font-semibold">{format(expr)}</span> for every row.
      </p>
      <table className="mt-3 w-full max-w-md border-collapse text-center font-mono text-sm">
        <thead>
          <tr className="border-b border-[var(--ink)]/15">
            {vars.map((v) => (
              <th key={v} scope="col" className="py-1">
                {v}
              </th>
            ))}
            <th scope="col" className="py-1">
              Output
            </th>
            {checked && <th scope="col" className="py-1 text-left font-sans text-xs font-medium">Working</th>}
          </tr>
        </thead>
        <tbody>
          {rows.map((r, i) => (
            <tr key={i} className={`border-b border-[var(--ink)]/8 ${checked && wrong[i] ? 'bg-[#b4532a]/10' : ''}`}>
              {vars.map((v) => (
                <td key={v} className="py-1">
                  {r.inputs[v]}
                </td>
              ))}
              <td className="py-1">
                <BitPicker
                  label={`Output for ${vars.map((v) => `${v}=${r.inputs[v]}`).join(' ')}`}
                  value={g[i] ?? null}
                  onChange={(b) => {
                    setGuess((all) => all.map((row, k) => (k === idx ? row.map((x, j) => (j === i ? b : x)) : row)))
                    setChecked(false)
                  }}
                />
              </td>
              {checked && <td className="py-1 text-left font-sans text-xs text-[var(--ink)]/75">{wrong[i] ? working(expr, r.inputs).map((s) => `${s.text}=${s.value}`).join(' → ') : ''}</td>}
            </tr>
          ))}
        </tbody>
      </table>
      <div className="mt-3 flex gap-2">
        <button
          type="button"
          className={btnPrimary}
          disabled={g.some((x) => x === null)}
          onClick={() => {
            setChecked(true)
            if (rows.every((r, i) => g[i] === r.output)) {
              const next = solved.map((x, i) => (i === idx ? true : x))
              setSolved(next)
              if (next.every(Boolean)) onComplete()
            }
          }}
        >
          Check table
        </button>
        {allRight && idx < TABLE_EXPRESSIONS.length - 1 && (
          <button type="button" className={btnSecondary} onClick={() => (setIdx(idx + 1), setChecked(false))}>
            Next expression
          </button>
        )}
      </div>
      {checked && (
        <Verdict ok={allRight}>
          {allRight
            ? idx === 2
              ? 'Notice this is the same table as A ⊕ B: two different expressions, one function.'
              : 'Every row matches.'
            : 'The highlighted rows show the working for each sub-expression. Compare it with your answer.'}
        </Verdict>
      )}
      <p className="mt-3 text-xs text-[var(--ink)]/70">
        {solved.filter(Boolean).length} of {TABLE_EXPRESSIONS.length} tables complete
      </p>
    </div>
  )
}

const ADDITION_PROBLEMS: [string, string][] = [
  ['01', '01'],
  ['10', '11'],
  ['011', '101'],
]

/** Binary addition done by hand, the way a chain of full adders computes it. */
export function BinaryAdditionSet({ problems = ADDITION_PROBLEMS, onComplete }: { problems?: [string, string][]; onComplete: () => void }) {
  const [inputs, setInputs] = useState<string[]>(problems.map(() => ''))
  const [checked, setChecked] = useState<boolean[]>(problems.map(() => false))
  const correct = problems.map(([a, b], i) => checked[i] && inputs[i]!.replace(/^0+(?=.)/, '') === rippleAdd(a, b).sum.replace(/^0+(?=.)/, ''))

  return (
    <ol className="grid gap-4 md:grid-cols-3">
      {problems.map(([a, b], i) => {
        const r = rippleAdd(a, b)
        const valid = /^[01]{1,6}$/.test(inputs[i]!)
        return (
          <li key={`${a}+${b}`} className="rounded-xl border border-[var(--ink)]/12 p-4">
            <p className="text-xs font-semibold text-[var(--ink)]/75">Problem {i + 1}</p>
            <pre className="mt-2 text-right font-mono text-xl leading-snug">
              {`  ${a}\n+ ${b.padStart(a.length, '0')}\n${'─'.repeat(a.length + 2)}`}
            </pre>
            <label className="mt-2 block text-sm" htmlFor={`sum-${i}`}>
              Sum in binary
            </label>
            <div className="mt-1 flex gap-2">
              <input
                id={`sum-${i}`}
                inputMode="numeric"
                value={inputs[i]}
                maxLength={6}
                onChange={(e) => {
                  setInputs((all) => all.map((x, j) => (j === i ? e.target.value.replace(/[^01]/g, '') : x)))
                  setChecked((c) => c.map((x, j) => (j === i ? false : x)))
                }}
                className="w-24 rounded-md border border-[var(--ink)]/25 bg-[var(--paper)] px-2 py-1.5 text-right font-mono focus-visible:outline-2 focus-visible:outline-[var(--accent)]"
              />
              <button
                type="button"
                className={btnSecondary}
                disabled={!valid}
                onClick={() => {
                  const next = checked.map((x, j) => (j === i ? true : x))
                  setChecked(next)
                  const allRight = problems.every(([pa, pb], j) => next[j] && inputs[j]!.replace(/^0+(?=.)/, '') === rippleAdd(pa, pb).sum.replace(/^0+(?=.)/, ''))
                  if (allRight) onComplete()
                }}
              >
                Check
              </button>
            </div>
            {checked[i] && (
              <Verdict ok={correct[i]!}>
                {a} + {b} = {r.sum} (that’s {parseInt(a, 2)} + {parseInt(b, 2)} = {parseInt(r.sum, 2)}). Carries from right to left: {r.carries.slice().reverse().join(', ')}.
                {!correct[i] && ' Add the rightmost column first, write the sum bit, and carry 1 whenever two or three 1s meet.'}
              </Verdict>
            )}
          </li>
        )
      })}
    </ol>
  )
}
