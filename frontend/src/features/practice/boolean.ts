/**
 * Boolean algebra for the Digital Electronics practice sets. A small hand-written parser: no eval,
 * no dynamic code. Accepts the notations learners meet in textbooks:
 *   NOT  A'  !A  ~A  ¬A  NOT A        AND  A·B  A*B  A&B  A AND B  AB (adjacent)
 *   OR   A+B  A|B  A OR B             XOR  A^B  A⊕B  A XOR B       NAND / NOR as words
 * Precedence, highest first: NOT, AND/NAND, XOR/XNOR, OR/NOR. Variables are single letters A–F.
 */

export type BinOp = 'AND' | 'OR' | 'XOR' | 'NAND' | 'NOR' | 'XNOR'
export type Expr = { t: 'var'; name: string } | { t: 'const'; value: 0 | 1 } | { t: 'not'; e: Expr } | { t: 'bin'; op: BinOp; l: Expr; r: Expr }

export class BoolSyntaxError extends Error {
  readonly position: number
  constructor(message: string, position: number) {
    super(message)
    this.position = position
  }
}

type Tok = { k: 'var' | 'const' | 'op' | 'not' | 'post' | 'lp' | 'rp'; v: string; pos: number }

const WORD_OPS: Record<string, Tok['k'] | BinOp> = { AND: 'AND', OR: 'OR', XOR: 'XOR', NAND: 'NAND', NOR: 'NOR', XNOR: 'XNOR', NOT: 'not' }
export const MAX_EXPRESSION_CHARS = 120
export const VARIABLE_LETTERS = 'ABCDEF'

function tokenize(src: string): Tok[] {
  if (src.length > MAX_EXPRESSION_CHARS) throw new BoolSyntaxError(`Keep expressions under ${MAX_EXPRESSION_CHARS} characters.`, MAX_EXPRESSION_CHARS)
  const toks: Tok[] = []
  let i = 0
  while (i < src.length) {
    const c = src[i]!
    if (/\s/.test(c)) {
      i++
      continue
    }
    const word = /^[A-Za-z]+/.exec(src.slice(i))?.[0]
    if (word && word.length > 1) {
      const up = word.toUpperCase()
      const op = WORD_OPS[up]
      if (!op && [...up].every((ch) => VARIABLE_LETTERS.includes(ch))) {
        // Adjacent variables such as AB or ABC: one variable per letter, joined by AND.
        for (let j = 0; j < word.length; j++) toks.push({ k: 'var', v: up[j]!, pos: i + j })
        i += word.length
        continue
      }
      if (!op) throw new BoolSyntaxError(`“${word}” isn’t a variable or operator. Use single letters A–F for variables.`, i)
      toks.push(op === 'not' ? { k: 'not', v: 'NOT', pos: i } : { k: 'op', v: op, pos: i })
      i += word.length
      continue
    }
    if (/[A-Za-z]/.test(c)) {
      const up = c.toUpperCase()
      if (!VARIABLE_LETTERS.includes(up)) throw new BoolSyntaxError(`Use variables A–F (found “${c}”).`, i)
      toks.push({ k: 'var', v: up, pos: i })
    } else if (c === '0' || c === '1') toks.push({ k: 'const', v: c, pos: i })
    else if ('·*&.∧'.includes(c)) toks.push({ k: 'op', v: 'AND', pos: i })
    else if ('+|∨'.includes(c)) toks.push({ k: 'op', v: 'OR', pos: i })
    else if ('^⊕'.includes(c)) toks.push({ k: 'op', v: 'XOR', pos: i })
    else if ('!~¬'.includes(c)) toks.push({ k: 'not', v: 'NOT', pos: i })
    else if ("'’′".includes(c)) toks.push({ k: 'post', v: "'", pos: i })
    else if (c === '(') toks.push({ k: 'lp', v: c, pos: i })
    else if (c === ')') toks.push({ k: 'rp', v: c, pos: i })
    else throw new BoolSyntaxError(`Unexpected “${c}”.`, i)
    i++
  }
  return toks
}

const PREC: Record<BinOp, number> = { OR: 1, NOR: 1, XOR: 2, XNOR: 2, AND: 3, NAND: 3 }

export function parseBoolean(src: string): Expr {
  const toks = tokenize(src)
  if (toks.length === 0) throw new BoolSyntaxError('Type an expression, for example A·B + C’.', 0)
  let p = 0
  const peek = () => toks[p]
  const startsOperand = (t: Tok | undefined) => !!t && (t.k === 'var' || t.k === 'const' || t.k === 'lp' || t.k === 'not')

  function primary(): Expr {
    const t = toks[p]
    if (!t) throw new BoolSyntaxError('The expression ends too early. Add a variable after the last operator.', src.length)
    let e: Expr
    if (t.k === 'not') {
      p++
      e = { t: 'not', e: primary() }
      return postfix(e)
    }
    if (t.k === 'var') {
      p++
      e = { t: 'var', name: t.v }
    } else if (t.k === 'const') {
      p++
      e = { t: 'const', value: t.v === '1' ? 1 : 0 }
    } else if (t.k === 'lp') {
      p++
      e = binary(0)
      if (peek()?.k !== 'rp') throw new BoolSyntaxError('A “(” is missing its closing “)”.', peek()?.pos ?? src.length)
      p++
    } else {
      throw new BoolSyntaxError(t.k === 'rp' ? 'There’s a “)” without a matching “(”.' : `“${t.v}” needs something on its left.`, t.pos)
    }
    return postfix(e)
  }
  function postfix(e: Expr): Expr {
    while (peek()?.k === 'post') {
      p++
      e = { t: 'not', e }
    }
    return e
  }
  function binary(minPrec: number): Expr {
    let left = primary()
    for (;;) {
      const t = peek()
      let op: BinOp | null = null
      if (t?.k === 'op') op = t.v as BinOp
      else if (startsOperand(t)) op = 'AND' // adjacency: AB means A·B
      if (!op || PREC[op] < minPrec) break
      if (t?.k === 'op') p++
      const right = binary(PREC[op] + 1)
      left = { t: 'bin', op, l: left, r: right }
    }
    return left
  }
  const expr = binary(0)
  if (p < toks.length) throw new BoolSyntaxError(toks[p]!.k === 'rp' ? 'There’s a “)” without a matching “(”.' : `Unexpected “${toks[p]!.v}”.`, toks[p]!.pos)
  return expr
}

export function variablesOf(e: Expr, acc = new Set<string>()): string[] {
  if (e.t === 'var') acc.add(e.name)
  else if (e.t === 'not') variablesOf(e.e, acc)
  else if (e.t === 'bin') {
    variablesOf(e.l, acc)
    variablesOf(e.r, acc)
  }
  return [...acc].sort()
}

export function applyOp(op: BinOp, a: 0 | 1, b: 0 | 1): 0 | 1 {
  switch (op) {
    case 'AND':
      return (a & b) as 0 | 1
    case 'OR':
      return (a | b) as 0 | 1
    case 'XOR':
      return (a ^ b) as 0 | 1
    case 'NAND':
      return (1 - (a & b)) as 0 | 1
    case 'NOR':
      return (1 - (a | b)) as 0 | 1
    case 'XNOR':
      return (1 - (a ^ b)) as 0 | 1
  }
}

export function evaluate(e: Expr, env: Record<string, 0 | 1>): 0 | 1 {
  switch (e.t) {
    case 'var':
      return env[e.name] ?? 0
    case 'const':
      return e.value
    case 'not':
      return (1 - evaluate(e.e, env)) as 0 | 1
    case 'bin':
      return applyOp(e.op, evaluate(e.l, env), evaluate(e.r, env))
  }
}

/** Canonical text with explicit operators, used to echo back how the input was read. */
export function format(e: Expr, parentPrec = 0): string {
  switch (e.t) {
    case 'var':
      return e.name
    case 'const':
      return String(e.value)
    case 'not':
      return e.e.t === 'var' || e.e.t === 'const' ? `${format(e.e)}′` : `(${format(e.e)})′`
    case 'bin': {
      const sym: Record<BinOp, string> = { AND: '·', OR: ' + ', XOR: ' ⊕ ', NAND: ' NAND ', NOR: ' NOR ', XNOR: ' XNOR ' }
      const prec = PREC[e.op]
      const s = `${format(e.l, prec)}${sym[e.op]}${format(e.r, prec + 1)}`
      return prec < parentPrec ? `(${s})` : s
    }
  }
}

export interface TruthRow {
  inputs: Record<string, 0 | 1>
  output: 0 | 1
}

/** Every input combination in binary counting order (000, 001, …), the order textbooks use. */
export function truthTable(e: Expr, vars = variablesOf(e)): TruthRow[] {
  const rows: TruthRow[] = []
  const n = vars.length
  for (let m = 0; m < 1 << n; m++) {
    const inputs: Record<string, 0 | 1> = {}
    vars.forEach((v, i) => (inputs[v] = ((m >> (n - 1 - i)) & 1) as 0 | 1))
    rows.push({ inputs, output: evaluate(e, inputs) })
  }
  return rows
}

export function minterms(rows: readonly TruthRow[]): number[] {
  return rows.flatMap((r, i) => (r.output ? [i] : []))
}

/** Step-by-step working for one row: each sub-expression with its value, innermost first. */
export function working(e: Expr, env: Record<string, 0 | 1>): { text: string; value: 0 | 1 }[] {
  const steps: { text: string; value: 0 | 1 }[] = []
  const walk = (x: Expr) => {
    if (x.t === 'not') walk(x.e)
    if (x.t === 'bin') {
      walk(x.l)
      walk(x.r)
    }
    if (x.t === 'not' || x.t === 'bin') steps.push({ text: format(x), value: evaluate(x, env) })
  }
  walk(e)
  return steps
}

export function equivalent(a: Expr, b: Expr): boolean {
  const vars = [...new Set([...variablesOf(a), ...variablesOf(b)])].sort()
  const ta = truthTable(a, vars)
  const tb = truthTable(b, vars)
  return ta.every((r, i) => r.output === tb[i]!.output)
}
