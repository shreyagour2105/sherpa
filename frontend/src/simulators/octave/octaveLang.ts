/**
 * A tiny, safe interpreter for a subset of MATLAB/Octave syntax.
 * Hand-written tokenizer and parser; never uses eval or Function.
 */

export interface Mat {
  rows: number
  cols: number
  data: number[] // row-major
}
export type Value = Mat | { text: string }
export const isText = (v: Value): v is { text: string } => 'text' in v

export class OctError extends Error {}

export const scalar = (n: number): Mat => ({ rows: 1, cols: 1, data: [n] })
const isScalar = (m: Mat) => m.rows === 1 && m.cols === 1

type Tok =
  | { t: 'num'; v: number }
  | { t: 'id'; v: string }
  | { t: 'str'; v: string }
  | { t: 'op'; v: string }

const OPS = ['.^', '.*', './', '==', '~=', '!=', '<=', '>=', "'", '+', '-', '*', '/', '^', '(', ')', '[', ']', ',', ';', ':', '<', '>', '=']

export function tokenize(src: string): Tok[] {
  const out: Tok[] = []
  let i = 0
  let depth = 0 // bracket depth for matrix whitespace rules
  const endsValue = () => {
    const p = out[out.length - 1]
    return p && (p.t === 'num' || p.t === 'id' || p.t === 'str' || (p.t === 'op' && (p.v === ')' || p.v === ']' || p.v === "'")))
  }
  while (i < src.length) {
    const ch = src[i]
    if (/\s/.test(ch)) {
      let j = i
      while (j < src.length && /\s/.test(src[j])) j++
      if (depth > 0 && endsValue()) {
        const nx = src[j]
        const nx2 = src[j + 1]
        const startsElem = nx !== undefined && (/[0-9.a-zA-Z_([]/.test(nx) || (nx === "'" && true) || ((nx === '-' || nx === '+') && nx2 !== undefined && !/\s/.test(nx2)))
        if (startsElem) out.push({ t: 'op', v: ',' })
      }
      i = j
      continue
    }
    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(src[i + 1] ?? ''))) {
      const m = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(src.slice(i))!
      out.push({ t: 'num', v: Number(m[0]) })
      i += m[0].length
      continue
    }
    if (/[a-zA-Z_]/.test(ch)) {
      const m = /^[a-zA-Z_][a-zA-Z0-9_]*/.exec(src.slice(i))!
      out.push({ t: 'id', v: m[0] })
      i += m[0].length
      continue
    }
    if (ch === "'" || ch === '"') {
      if (ch === "'" && endsValue() && !/\s/.test(src[i - 1] ?? ' ')) {
        out.push({ t: 'op', v: "'" })
        i++
        continue
      }
      const end = src.indexOf(ch, i + 1)
      if (end < 0) throw new OctError('parse error: unterminated character string constant')
      out.push({ t: 'str', v: src.slice(i + 1, end) })
      i = end + 1
      continue
    }
    const op = OPS.find((o) => src.startsWith(o, i))
    if (!op) throw new OctError(`parse error: invalid character '${ch}'`)
    if (op === '[') depth++
    if (op === ']') depth = Math.max(0, depth - 1)
    out.push({ t: 'op', v: op === '!=' ? '~=' : op })
    i += op.length
  }
  return out
}

export type Fn = (args: Value[], nargout: number) => Value | null
export interface Env {
  vars: Map<string, Value>
  call: (name: string, args: Value[]) => Value | null
}

const dims = (m: Mat) => `${m.rows}x${m.cols}`

function elementwise(a: Mat, b: Mat, f: (x: number, y: number) => number, name: string): Mat {
  if (isScalar(a)) return { ...b, data: b.data.map((y) => f(a.data[0], y)) }
  if (isScalar(b)) return { ...a, data: a.data.map((x) => f(x, b.data[0])) }
  if (a.rows !== b.rows || a.cols !== b.cols) throw new OctError(`operator ${name}: nonconformant arguments (op1 is ${dims(a)}, op2 is ${dims(b)})`)
  return { ...a, data: a.data.map((x, i) => f(x, b.data[i])) }
}

function matmul(a: Mat, b: Mat): Mat {
  if (isScalar(a) || isScalar(b)) return elementwise(a, b, (x, y) => x * y, '*')
  if (a.cols !== b.rows) {
    const hint = a.rows === b.rows && a.cols === b.cols ? ' — for element-by-element use .*' : ''
    throw new OctError(`operator *: nonconformant arguments (op1 is ${dims(a)}, op2 is ${dims(b)})${hint}`)
  }
  const data: number[] = []
  for (let r = 0; r < a.rows; r++)
    for (let c = 0; c < b.cols; c++) {
      let sum = 0
      for (let k = 0; k < a.cols; k++) sum += a.data[r * a.cols + k] * b.data[k * b.cols + c]
      data.push(sum)
    }
  return { rows: a.rows, cols: b.cols, data }
}

function power(a: Mat, b: Mat): Mat {
  if (isScalar(a) && isScalar(b)) return scalar(a.data[0] ** b.data[0])
  throw new OctError(`for x^y, only square matrix arguments are permitted and one argument must be scalar.  Use .^ for elementwise power.`)
}

const transpose = (m: Mat): Mat => {
  const data: number[] = []
  for (let c = 0; c < m.cols; c++) for (let r = 0; r < m.rows; r++) data.push(m.data[r * m.cols + c])
  return { rows: m.cols, cols: m.rows, data }
}

function asMat(v: Value): Mat {
  if (isText(v)) return { rows: 1, cols: v.text.length, data: [...v.text].map((c) => c.charCodeAt(0)) }
  return v
}

export class Parser {
  private i = 0
  private toks: Tok[]
  private env: Env
  constructor(toks: Tok[], env: Env) {
    this.toks = toks
    this.env = env
  }
  peek(o = 0) {
    return this.toks[this.i + o]
  }
  isOp(v: string, o = 0) {
    const t = this.peek(o)
    return t?.t === 'op' && t.v === v
  }
  eat(v: string) {
    if (!this.isOp(v)) throw new OctError(`parse error: expected '${v}'`)
    this.i++
  }
  atEnd() {
    return this.i >= this.toks.length
  }
  expr(): Value {
    return this.comparison()
  }
  comparison(): Value {
    let left = this.range()
    for (;;) {
      const t = this.peek()
      if (t?.t === 'op' && ['==', '~=', '<', '<=', '>', '>='].includes(t.v)) {
        this.i++
        const right = this.range()
        const f: Record<string, (x: number, y: number) => number> = {
          '==': (x, y) => +(x === y),
          '~=': (x, y) => +(x !== y),
          '<': (x, y) => +(x < y),
          '<=': (x, y) => +(x <= y),
          '>': (x, y) => +(x > y),
          '>=': (x, y) => +(x >= y),
        }
        left = elementwise(asMat(left), asMat(right), f[t.v], t.v)
      } else return left
    }
  }
  range(): Value {
    const a = this.additive()
    if (!this.isOp(':')) return a
    this.i++
    const b = this.additive()
    const start = asMat(a).data[0]
    let step = 1
    let stop = asMat(b).data[0]
    if (this.isOp(':')) {
      this.i++
      step = stop
      stop = asMat(this.additive()).data[0]
    }
    if (step === 0) return { rows: 1, cols: 0, data: [] }
    const data: number[] = []
    const n = Math.floor((stop - start) / step + 1e-10)
    if (n + 1 > 1_000_000) throw new OctError('out of memory or dimension too large for Octave\'s index type')
    for (let k = 0; k <= n; k++) data.push(start + k * step)
    return { rows: 1, cols: data.length, data }
  }
  additive(): Value {
    let left = this.multiplicative()
    for (;;) {
      if (this.isOp('+') || this.isOp('-')) {
        const op = (this.peek() as { v: string }).v
        this.i++
        const right = this.multiplicative()
        left = elementwise(asMat(left), asMat(right), op === '+' ? (x, y) => x + y : (x, y) => x - y, op)
      } else return left
    }
  }
  multiplicative(): Value {
    let left = this.unary()
    for (;;) {
      const t = this.peek()
      if (t?.t === 'op' && ['*', '/', '.*', './'].includes(t.v)) {
        this.i++
        const right = asMat(this.unary())
        const l = asMat(left)
        if (t.v === '*') left = matmul(l, right)
        else if (t.v === '.*') left = elementwise(l, right, (x, y) => x * y, '.*')
        else if (t.v === './') left = elementwise(l, right, (x, y) => x / y, './')
        else {
          if (!isScalar(right)) throw new OctError(`operator /: nonconformant arguments (op1 is ${dims(l)}, op2 is ${dims(right)}) — for element-by-element use ./`)
          left = elementwise(l, right, (x, y) => x / y, '/')
        }
      } else return left
    }
  }
  unary(): Value {
    if (this.isOp('-')) {
      this.i++
      const v = asMat(this.unary())
      return { ...v, data: v.data.map((x) => -x) }
    }
    if (this.isOp('+')) {
      this.i++
      return this.unary()
    }
    return this.power()
  }
  power(): Value {
    const base = this.postfix()
    if (this.isOp('^') || this.isOp('.^')) {
      const op = (this.peek() as { v: string }).v
      this.i++
      const neg = this.isOp('-')
      if (neg) this.i++
      let e = asMat(this.postfix())
      if (neg) e = { ...e, data: e.data.map((x) => -x) }
      return op === '^' ? power(asMat(base), e) : elementwise(asMat(base), e, (x, y) => x ** y, '.^')
    }
    return base
  }
  postfix(): Value {
    let v = this.primary()
    while (this.isOp("'")) {
      this.i++
      v = transpose(asMat(v))
    }
    return v
  }
  args(): Value[] {
    this.eat('(')
    const out: Value[] = []
    if (this.isOp(')')) {
      this.i++
      return out
    }
    for (;;) {
      out.push(this.expr())
      if (this.isOp(',')) {
        this.i++
        continue
      }
      this.eat(')')
      return out
    }
  }
  primary(): Value {
    const t = this.peek()
    if (!t) throw new OctError('parse error: the line ends too early')
    if (t.t === 'num') {
      this.i++
      return scalar(t.v)
    }
    if (t.t === 'str') {
      this.i++
      return { text: t.v }
    }
    if (t.t === 'id') {
      this.i++
      const known = this.env.vars.get(t.v)
      if (this.isOp('(')) {
        const args = this.args()
        if (known) return index(known, args, t.v)
        const r = this.env.call(t.v, args)
        if (!r) throw new OctError(`value on right hand side of assignment: ${t.v}() returns nothing`)
        return r
      }
      if (known) return known
      const r = this.env.call(t.v, [])
      if (!r) throw new OctError(`'${t.v}' undefined`)
      return r
    }
    if (t.v === '(') {
      this.i++
      const v = this.expr()
      this.eat(')')
      return v
    }
    if (t.v === '[') {
      this.i++
      const rows: number[][] = [[]]
      while (!this.isOp(']')) {
        if (this.atEnd()) throw new OctError("parse error: missing ']'")
        if (this.isOp(',')) {
          this.i++
          continue
        }
        if (this.isOp(';')) {
          this.i++
          rows.push([])
          continue
        }
        const v = asMat(this.expr())
        rows[rows.length - 1].push(...v.data)
      }
      this.i++
      const filled = rows.filter((r) => r.length)
      if (!filled.length) return { rows: 0, cols: 0, data: [] }
      const cols = filled[0].length
      if (filled.some((r) => r.length !== cols)) throw new OctError('vertical dimensions mismatch (rows have different numbers of columns)')
      return { rows: filled.length, cols, data: filled.flat() }
    }
    throw new OctError(`parse error near '${t.v}'`)
  }
}

function index(v: Value, args: Value[], name: string): Value {
  const m = asMat(v)
  const idx = args.map((a) => asMat(a).data)
  const pick = (k: number) => {
    if (!Number.isInteger(k) || k < 1) throw new OctError(`index (${k}): subscripts must be either integers 1 to (2^63)-1 or logicals`)
    if (k > m.data.length) throw new OctError(`index (${k}): out of bound; value ${k} out of bound ${m.data.length}  (dimensions of ${name} are ${dims(m)})`)
    return m.data[k - 1]
  }
  if (idx.length === 1) {
    const data = idx[0].map(pick)
    return { rows: 1, cols: data.length, data }
  }
  if (idx.length === 2) {
    const data: number[] = []
    for (const r of idx[0]) for (const c of idx[1]) {
      if (r < 1 || r > m.rows || c < 1 || c > m.cols) throw new OctError(`${name}(${r},_): out of bound ${m.rows}`)
      data.push(m.data[(r - 1) * m.cols + (c - 1)])
    }
    return { rows: idx[0].length, cols: idx[1].length, data }
  }
  throw new OctError('only 1 or 2 indices are supported here')
}

/** Splits a line into statements at top-level ; and , (outside brackets, parens and strings). */
export function splitStatements(line: string): { text: string; quiet: boolean }[] {
  const out: { text: string; quiet: boolean }[] = []
  let depth = 0
  let cur = ''
  let q: string | null = null
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]
    if (q) {
      if (ch === q) q = null
      cur += ch
      continue
    }
    if ((ch === '"' || ch === "'") && !/[\w)\]'.]/.test(line[i - 1] ?? ' ')) q = ch
    if (ch === '(' || ch === '[') depth++
    if (ch === ')' || ch === ']') depth--
    if (depth === 0 && (ch === ';' || ch === ',')) {
      if (cur.trim()) out.push({ text: cur.trim(), quiet: ch === ';' })
      cur = ''
      continue
    }
    cur += ch
  }
  if (cur.trim()) out.push({ text: cur.trim(), quiet: false })
  return out
}

const fmtNum = (x: number, allInt: boolean) => {
  if (Number.isNaN(x)) return 'NaN'
  if (!Number.isFinite(x)) return x > 0 ? 'Inf' : '-Inf'
  if (allInt) return String(x)
  return Math.abs(x) >= 1e5 || (Math.abs(x) < 1e-4 && x !== 0) ? x.toExponential(4) : x.toFixed(4)
}

/** Octave-style display of `name = value`. */
export function display(name: string, v: Value): string[] {
  if (isText(v)) return [`${name} = ${v.text}`]
  if (v.rows * v.cols === 0) return [`${name} = [](${dims(v)})`]
  const allInt = v.data.every((x) => Number.isInteger(x))
  if (isScalar(v)) return [`${name} = ${fmtNum(v.data[0], allInt)}`]
  const cells = v.data.map((x) => fmtNum(x, allInt))
  const w = Math.max(...cells.map((c) => c.length)) + 3
  const lines = [`${name} =`, '']
  const maxCols = 8
  const shownRows = Math.min(v.rows, 10)
  for (let r = 0; r < shownRows; r++) {
    const row = cells.slice(r * v.cols, r * v.cols + Math.min(v.cols, maxCols)).map((c) => c.padStart(w)).join('')
    lines.push(row + (v.cols > maxCols ? `   … (${v.cols} columns)` : ''))
  }
  if (v.rows > shownRows) lines.push(`   … (${v.rows} rows)`)
  lines.push('')
  return lines
}
