import { all, create } from 'mathjs'
import type { OctavePlotData, OctaveValue } from '@sherpa/shared'

export const MAX_INPUT_LENGTH = 500
export const MAX_MATRIX_DIM = 50
export const MAX_VECTOR_LENGTH = 500
export const MAX_SCRIPT_LINES = 100

// Create a restricted Math.js instance with dangerous/dynamic functions disabled.
const math = create(all)
const mathLusolve = math.lusolve.bind(math)
const mathDet = math.det.bind(math)
const mathInv = math.inv.bind(math)

math.import(
  {
    import: () => {
      throw new Error('import is disabled in this safe educational environment')
    },
    createUnit: () => {
      throw new Error('createUnit is disabled in this safe educational environment')
    },
    evaluate: () => {
      throw new Error('evaluate is disabled in this safe educational environment')
    },
    parse: () => {
      throw new Error('parse is disabled in this safe educational environment')
    },
    simplify: () => {
      throw new Error('simplify is disabled in this safe educational environment')
    },
    derivative: () => {
      throw new Error('derivative is disabled in this safe educational environment')
    },
    resolve: () => {
      throw new Error('resolve is disabled in this safe educational environment')
    },
  },
  { override: true },
)

const FORBIDDEN_IDENTIFIERS = new Set([
  '__proto__',
  'constructor',
  'prototype',
  'eval',
  'Function',
  'require',
  'import',
  'window',
  'globalThis',
  'process',
  'document',
  'fetch',
  'XMLHttpRequest',
])

const BUILTIN_CONSTANTS: Record<string, number> = {
  pi: Math.PI,
  e: Math.E,
  eps: Number.EPSILON,
  inf: Infinity,
  Inf: Infinity,
  nan: NaN,
  NaN: NaN,
  true: 1,
  false: 0,
}

const ELEMENTWISE_MATH_FUNCS: Record<string, (x: number) => number> = {
  sin: Math.sin,
  cos: Math.cos,
  tan: Math.tan,
  exp: Math.exp,
  log: Math.log,
  log10: Math.log10,
  sqrt: Math.sqrt,
  abs: Math.abs,
  round: Math.round,
  floor: Math.floor,
  ceil: Math.ceil,
}

const ALL_BUILTINS = new Set([
  ...Object.keys(ELEMENTWISE_MATH_FUNCS),
  'linspace',
  'zeros',
  'ones',
  'eye',
  'size',
  'length',
  'sum',
  'mean',
  'min',
  'max',
  'det',
  'inv',
  'plot',
  'xlabel',
  'ylabel',
  'title',
])

type RuntimeVal =
  | OctaveValue
  | { kind: 'string'; value: string }
  | { kind: 'colon' }
  | { kind: 'void' }

type TokenType =
  | 'number'
  | 'string'
  | 'ident'
  | 'op'
  | 'lparen'
  | 'rparen'
  | 'lbracket'
  | 'rbracket'
  | 'comma'
  | 'semicolon'
  | 'colon'
  | 'assign'
  | 'transpose'

interface Token {
  type: TokenType
  value: string
  spaceBefore: boolean
}

export interface EvalResult {
  ok: boolean
  output: string
  error: string
  variables: Record<string, OctaveValue>
  lastResult: OctaveValue | null
  plot: OctavePlotData | null
  indexedDelta: number
  solvedLinearDelta: number
  mathFuncDelta: number
  plotDelta: number
}

function assertBounds(rows: number, cols: number): void {
  if (rows <= 0 || cols <= 0) {
    throw new Error('Matrix dimensions must be positive')
  }
  if (rows === 1 || cols === 1) {
    if (Math.max(rows, cols) > MAX_VECTOR_LENGTH) {
      throw new Error(`Vector length ${Math.max(rows, cols)} exceeds maximum allowed (${MAX_VECTOR_LENGTH})`)
    }
  } else if (rows > MAX_MATRIX_DIM || cols > MAX_MATRIX_DIM) {
    throw new Error(`Matrix dimension ${rows}x${cols} exceeds maximum allowed (${MAX_MATRIX_DIM}x${MAX_MATRIX_DIM})`)
  }
}

function toMatrix(val: OctaveValue): { rows: number; cols: number; data: number[][] } {
  if (val.kind === 'scalar') {
    return { rows: 1, cols: 1, data: [[val.value]] }
  }
  return val
}

function normalizeValue(rows: number, cols: number, data: number[][]): OctaveValue {
  assertBounds(rows, cols)
  if (rows === 1 && cols === 1) {
    return { kind: 'scalar', value: data[0][0] }
  }
  return { kind: 'matrix', rows, cols, data }
}

function isScalar(val: OctaveValue): boolean {
  return val.kind === 'scalar' || (val.rows === 1 && val.cols === 1)
}

function getScalar(val: OctaveValue): number {
  if (val.kind === 'scalar') return val.value
  if (val.rows === 1 && val.cols === 1) return val.data[0][0]
  throw new Error('Expected a scalar value')
}

export function formatOctaveValue(val: OctaveValue): string {
  const fmtNum = (n: number): string => {
    if (!Number.isFinite(n)) return String(n)
    const rounded = Math.abs(n) < 1e-12 ? 0 : n
    if (Number.isInteger(rounded)) return String(rounded)
    return Number(rounded.toPrecision(6)).toString()
  }
  if (val.kind === 'scalar') {
    return fmtNum(val.value)
  }
  const lines = val.data.map((row) => '  ' + row.map((v) => fmtNum(v).padStart(8)).join(' '))
  return lines.join('\n')
}

function tokenize(input: string): Token[] {
  const tokens: Token[] = []
  let i = 0
  let spaceBefore = false

  while (i < input.length) {
    const ch = input[i]

    if (ch === ' ' || ch === '\t' || ch === '\r' || ch === '\n') {
      spaceBefore = true
      i++
      continue
    }

    // Comment to end of line
    if (ch === '%') {
      while (i < input.length && input[i] !== '\n') i++
      continue
    }

    // Single quote: transpose or string literal
    if (ch === "'") {
      const prev = tokens[tokens.length - 1]
      const isTranspose =
        prev !== undefined &&
        (prev.type === 'ident' ||
          prev.type === 'number' ||
          prev.type === 'rparen' ||
          prev.type === 'rbracket' ||
          prev.type === 'transpose')

      if (isTranspose) {
        tokens.push({ type: 'transpose', value: "'", spaceBefore })
        spaceBefore = false
        i++
        continue
      }

      // String literal '...'
      let j = i + 1
      let str = ''
      let closed = false
      while (j < input.length) {
        if (input[j] === "'") {
          if (input[j + 1] === "'") {
            str += "'"
            j += 2
            continue
          }
          closed = true
          j++
          break
        }
        str += input[j]
        j++
      }
      if (!closed) {
        throw new Error('Unterminated string literal')
      }
      tokens.push({ type: 'string', value: str, spaceBefore })
      spaceBefore = false
      i = j
      continue
    }

    // Numbers: 123, 3.14, .5, 1e-5
    if ((ch >= '0' && ch <= '9') || (ch === '.' && i + 1 < input.length && input[i + 1] >= '0' && input[i + 1] <= '9')) {
      let j = i
      while (j < input.length && ((input[j] >= '0' && input[j] <= '9') || input[j] === '.')) j++
      if (j < input.length && (input[j] === 'e' || input[j] === 'E')) {
        let k = j + 1
        if (k < input.length && (input[k] === '+' || input[k] === '-')) k++
        if (k < input.length && input[k] >= '0' && input[k] <= '9') {
          while (k < input.length && input[k] >= '0' && input[k] <= '9') k++
          j = k
        }
      }
      const numStr = input.slice(i, j)
      const parsed = Number(numStr)
      if (Number.isNaN(parsed)) {
        throw new Error(`Invalid numeric literal "${numStr}"`)
      }
      tokens.push({ type: 'number', value: numStr, spaceBefore })
      spaceBefore = false
      i = j
      continue
    }

    // Identifiers
    if ((ch >= 'a' && ch <= 'z') || (ch >= 'A' && ch <= 'Z') || ch === '_') {
      let j = i
      while (
        j < input.length &&
        ((input[j] >= 'a' && input[j] <= 'z') ||
          (input[j] >= 'A' && input[j] <= 'Z') ||
          (input[j] >= '0' && input[j] <= '9') ||
          input[j] === '_')
      ) {
        j++
      }
      const ident = input.slice(i, j)
      if (FORBIDDEN_IDENTIFIERS.has(ident)) {
        throw new Error(`Identifier "${ident}" is not permitted`)
      }
      tokens.push({ type: 'ident', value: ident, spaceBefore })
      spaceBefore = false
      i = j
      continue
    }

    // Element-wise operators .*, ./, .^
    if (ch === '.' && i + 1 < input.length && (input[i + 1] === '*' || input[i + 1] === '/' || input[i + 1] === '^')) {
      tokens.push({ type: 'op', value: input.slice(i, i + 2), spaceBefore })
      spaceBefore = false
      i += 2
      continue
    }

    // Single-character operators and punctuation
    if (ch === '+' || ch === '-' || ch === '*' || ch === '/' || ch === '\\' || ch === '^') {
      tokens.push({ type: 'op', value: ch, spaceBefore })
      spaceBefore = false
      i++
      continue
    }
    if (ch === '(') {
      tokens.push({ type: 'lparen', value: ch, spaceBefore })
      spaceBefore = false
      i++
      continue
    }
    if (ch === ')') {
      tokens.push({ type: 'rparen', value: ch, spaceBefore })
      spaceBefore = false
      i++
      continue
    }
    if (ch === '[') {
      tokens.push({ type: 'lbracket', value: ch, spaceBefore })
      spaceBefore = false
      i++
      continue
    }
    if (ch === ']') {
      tokens.push({ type: 'rbracket', value: ch, spaceBefore })
      spaceBefore = false
      i++
      continue
    }
    if (ch === ',') {
      tokens.push({ type: 'comma', value: ch, spaceBefore })
      spaceBefore = false
      i++
      continue
    }
    if (ch === ';') {
      tokens.push({ type: 'semicolon', value: ch, spaceBefore })
      spaceBefore = false
      i++
      continue
    }
    if (ch === ':') {
      tokens.push({ type: 'colon', value: ch, spaceBefore })
      spaceBefore = false
      i++
      continue
    }
    if (ch === '=') {
      tokens.push({ type: 'assign', value: ch, spaceBefore })
      spaceBefore = false
      i++
      continue
    }

    throw new Error(`Unexpected character "${ch}"`)
  }

  return tokens
}

function elementwiseBinary(
  a: OctaveValue,
  b: OctaveValue,
  op: (x: number, y: number) => number,
  opName: string,
): OctaveValue {
  if (isScalar(a) && isScalar(b)) {
    return { kind: 'scalar', value: op(getScalar(a), getScalar(b)) }
  }
  const ma = toMatrix(a)
  const mb = toMatrix(b)
  if (isScalar(a)) {
    const s = getScalar(a)
    const data = mb.data.map((row) => row.map((v) => op(s, v)))
    return normalizeValue(mb.rows, mb.cols, data)
  }
  if (isScalar(b)) {
    const s = getScalar(b)
    const data = ma.data.map((row) => row.map((v) => op(v, s)))
    return normalizeValue(ma.rows, ma.cols, data)
  }
  if (ma.rows !== mb.rows || ma.cols !== mb.cols) {
    throw new Error(`Matrix dimensions must agree for '${opName}': ${ma.rows}x${ma.cols} and ${mb.rows}x${mb.cols}`)
  }
  const data = ma.data.map((row, r) => row.map((v, c) => op(v, mb.data[r][c])))
  return normalizeValue(ma.rows, ma.cols, data)
}

function matrixMultiply(a: OctaveValue, b: OctaveValue): OctaveValue {
  if (isScalar(a) || isScalar(b)) {
    return elementwiseBinary(a, b, (x, y) => x * y, '*')
  }
  const ma = toMatrix(a)
  const mb = toMatrix(b)
  if (ma.cols !== mb.rows) {
    throw new Error(`Matrix dimensions must agree for '*': ${ma.rows}x${ma.cols} and ${mb.rows}x${mb.cols}`)
  }
  assertBounds(ma.rows, mb.cols)
  const data: number[][] = Array.from({ length: ma.rows }, (_, r) =>
    Array.from({ length: mb.cols }, (_, c) => {
      let sum = 0
      for (let k = 0; k < ma.cols; k++) {
        sum += ma.data[r][k] * mb.data[k][c]
      }
      return sum
    }),
  )
  return normalizeValue(ma.rows, mb.cols, data)
}

function matrixTranspose(a: OctaveValue): OctaveValue {
  if (a.kind === 'scalar') return a
  assertBounds(a.cols, a.rows)
  const data: number[][] = Array.from({ length: a.cols }, (_, r) =>
    Array.from({ length: a.rows }, (_, c) => a.data[c][r]),
  )
  return normalizeValue(a.cols, a.rows, data)
}

function matrixPower(a: OctaveValue, exp: OctaveValue): OctaveValue {
  if (!isScalar(exp)) {
    throw new Error("Exponent for '^' must be a scalar")
  }
  const n = getScalar(exp)
  if (isScalar(a)) {
    return { kind: 'scalar', value: Math.pow(getScalar(a), n) }
  }
  const ma = toMatrix(a)
  if (ma.rows !== ma.cols) {
    throw new Error(`Matrix must be square for '^' (got ${ma.rows}x${ma.cols})`)
  }
  if (!Number.isInteger(n) || n < 0) {
    throw new Error("Matrix power '^' requires a non-negative integer exponent")
  }
  if (n === 0) {
    const data = Array.from({ length: ma.rows }, (_, r) =>
      Array.from({ length: ma.cols }, (_, c) => (r === c ? 1 : 0)),
    )
    return normalizeValue(ma.rows, ma.cols, data)
  }
  let res: OctaveValue = a
  for (let i = 1; i < n; i++) {
    res = matrixMultiply(res, a)
  }
  return res
}

function solveLinearSystem(a: OctaveValue, b: OctaveValue): OctaveValue {
  if (isScalar(a)) {
    const s = getScalar(a)
    if (s === 0) throw new Error('Division by zero in linear solve')
    return elementwiseBinary(b, a, (x, y) => x / y, '\\')
  }
  const ma = toMatrix(a)
  const mb = toMatrix(b)
  if (ma.rows !== ma.cols) {
    throw new Error(`Coefficient matrix A must be square for 'A \\ b' (got ${ma.rows}x${ma.cols})`)
  }
  if (mb.rows !== ma.rows) {
    throw new Error(`Right-hand side b must have ${ma.rows} rows for 'A \\ b' (got ${mb.rows}x${mb.cols})`)
  }

  const detVal = mathDet(ma.data)
  if (typeof detVal !== 'number' || Math.abs(detVal) < 1e-12) {
    throw new Error('Matrix is singular to working precision')
  }

  // Solve column by column so both vector and multi-column b work cleanly
  const cols: number[][] = []
  for (let c = 0; c < mb.cols; c++) {
    const rhs = mb.data.map((row) => [row[c]])
    const solved = mathLusolve(ma.data, rhs) as number[][]
    cols.push(solved.map((row) => row[0]))
  }
  const data: number[][] = Array.from({ length: ma.cols }, (_, r) =>
    Array.from({ length: mb.cols }, (_, c) => cols[c][r]),
  )
  return normalizeValue(ma.cols, mb.cols, data)
}

function buildColonRange(startVal: number, stepVal: number, stopVal: number): OctaveValue {
  if (!Number.isFinite(startVal) || !Number.isFinite(stepVal) || !Number.isFinite(stopVal)) {
    throw new Error('Colon range bounds must be finite numbers')
  }
  if (stepVal === 0) {
    throw new Error('Colon range step cannot be zero')
  }
  const values: number[] = []
  if (stepVal > 0) {
    for (let k = 0; ; k++) {
      const v = startVal + k * stepVal
      if (v > stopVal + 1e-12) break
      values.push(v)
      if (values.length > MAX_VECTOR_LENGTH) {
        throw new Error(`Colon range exceeds maximum vector length (${MAX_VECTOR_LENGTH})`)
      }
    }
  } else {
    for (let k = 0; ; k++) {
      const v = startVal + k * stepVal
      if (v < stopVal - 1e-12) break
      values.push(v)
      if (values.length > MAX_VECTOR_LENGTH) {
        throw new Error(`Colon range exceeds maximum vector length (${MAX_VECTOR_LENGTH})`)
      }
    }
  }
  if (values.length === 0) {
    throw new Error('Empty colon range is not supported')
  }
  return normalizeValue(1, values.length, [values])
}

function extract1DArray(val: OctaveValue, label: string): number[] {
  const m = toMatrix(val)
  if (m.rows === 1) return [...m.data[0]]
  if (m.cols === 1) return m.data.map((r) => r[0])
  throw new Error(`${label} must be a 1D vector (got ${m.rows}x${m.cols})`)
}

function resolveIndexList(arg: RuntimeVal, maxDim: number, axisLabel: string): number[] {
  if (arg.kind === 'colon') {
    return Array.from({ length: maxDim }, (_, i) => i)
  }
  if (arg.kind === 'string' || arg.kind === 'void') {
    throw new Error(`Invalid ${axisLabel} index`)
  }
  const arr = extract1DArray(arg, `${axisLabel} index`)
  return arr.map((v) => {
    if (!Number.isInteger(v) || v < 1 || v > maxDim) {
      throw new Error(`Index out of bounds: ${axisLabel} ${v} is outside 1..${maxDim}`)
    }
    return v - 1
  })
}

function indexMatrix(target: OctaveValue, args: RuntimeVal[]): OctaveValue {
  const m = toMatrix(target)
  if (args.length === 1) {
    const arg = args[0]
    if (m.rows === 1 || m.cols === 1) {
      const flat = m.rows === 1 ? m.data[0] : m.data.map((r) => r[0])
      const indices = resolveIndexList(arg, flat.length, 'index')
      const selected = indices.map((idx) => flat[idx])
      if (m.cols === 1 && m.rows > 1) {
        return normalizeValue(selected.length, 1, selected.map((v) => [v]))
      }
      return normalizeValue(1, selected.length, [selected])
    }
    // Linear column-major indexing on 2D matrix
    const flat: number[] = []
    for (let c = 0; c < m.cols; c++) {
      for (let r = 0; r < m.rows; r++) {
        flat.push(m.data[r][c])
      }
    }
    const indices = resolveIndexList(arg, flat.length, 'linear index')
    const selected = indices.map((idx) => flat[idx])
    return normalizeValue(selected.length, 1, selected.map((v) => [v]))
  }

  if (args.length === 2) {
    const rowIndices = resolveIndexList(args[0], m.rows, 'row')
    const colIndices = resolveIndexList(args[1], m.cols, 'column')
    const data = rowIndices.map((r) => colIndices.map((c) => m.data[r][c]))
    return normalizeValue(rowIndices.length, colIndices.length, data)
  }

  throw new Error('Indexing supports 1 or 2 arguments: v(i) or A(r, c)')
}

class Parser {
  private tokens: Token[]
  private pos = 0
  private variables: Record<string, OctaveValue>
  private plot: OctavePlotData | null
  public indexedDelta = 0
  public solvedLinearDelta = 0
  public mathFuncDelta = 0
  public plotDelta = 0

  constructor(tokens: Token[], variables: Record<string, OctaveValue>, plot: OctavePlotData | null) {
    this.tokens = tokens
    this.variables = variables
    this.plot = plot
  }

  public getPlot(): OctavePlotData | null {
    return this.plot
  }

  private peek(offset = 0): Token | undefined {
    return this.tokens[this.pos + offset]
  }

  private consume(): Token {
    const tok = this.tokens[this.pos]
    this.pos++
    return tok
  }

  private expectOctaveValue(val: RuntimeVal, context: string): OctaveValue {
    if (val.kind === 'scalar' || val.kind === 'matrix') return val
    throw new Error(`Expected numeric value in ${context}`)
  }

  public parseStatements(): { lastValue: RuntimeVal | null; lastSuppressed: boolean } {
    let lastValue: RuntimeVal | null = null
    let lastSuppressed = false

    while (this.pos < this.tokens.length) {
      if (this.peek()?.type === 'semicolon' || this.peek()?.type === 'comma') {
        this.consume()
        continue
      }
      const val = this.parseStatement()
      lastValue = val
      if (this.peek()?.type === 'semicolon') {
        lastSuppressed = true
        this.consume()
      } else if (this.peek()?.type === 'comma') {
        lastSuppressed = false
        this.consume()
      } else {
        lastSuppressed = false
        if (this.pos < this.tokens.length) {
          throw new Error(`Unexpected token "${this.peek()?.value}"`)
        }
      }
    }
    return { lastValue, lastSuppressed }
  }

  private parseStatement(): RuntimeVal {
    const first = this.peek()
    const second = this.peek(1)
    if (first?.type === 'ident' && second?.type === 'assign') {
      const varName = first.value
      if (ALL_BUILTINS.has(varName)) {
        throw new Error(`Cannot overwrite built-in function "${varName}"`)
      }
      this.consume() // ident
      this.consume() // =
      const val = this.expectOctaveValue(this.parseExpr(), `assignment to ${varName}`)
      this.variables[varName] = val
      return val
    }
    const val = this.parseExpr()
    if (val.kind === 'scalar' || val.kind === 'matrix') {
      this.variables.ans = val
    }
    return val
  }

  private parseExpr(): RuntimeVal {
    return this.parseColon()
  }

  private parseColon(): RuntimeVal {
    if (this.peek()?.type === 'colon') {
      this.consume()
      return { kind: 'colon' }
    }
    const start = this.parseAdd()
    if (this.peek()?.type !== 'colon') {
      return start
    }
    this.consume() // :
    const mid = this.expectOctaveValue(this.parseAdd(), 'colon range')
    if (this.peek()?.type === 'colon') {
      this.consume() // :
      const stop = this.expectOctaveValue(this.parseAdd(), 'colon range')
      return buildColonRange(getScalar(this.expectOctaveValue(start, 'colon range')), getScalar(mid), getScalar(stop))
    }
    return buildColonRange(getScalar(this.expectOctaveValue(start, 'colon range')), 1, getScalar(mid))
  }

  private parseAdd(): RuntimeVal {
    let left = this.parseMul()
    while (this.peek()?.type === 'op' && (this.peek()!.value === '+' || this.peek()!.value === '-')) {
      const op = this.consume().value
      const right = this.parseMul()
      const a = this.expectOctaveValue(left, op)
      const b = this.expectOctaveValue(right, op)
      left = elementwiseBinary(a, b, op === '+' ? (x, y) => x + y : (x, y) => x - y, op)
    }
    return left
  }

  private parseMul(): RuntimeVal {
    let left = this.parsePow()
    while (
      this.peek()?.type === 'op' &&
      (this.peek()!.value === '*' ||
        this.peek()!.value === '/' ||
        this.peek()!.value === '\\' ||
        this.peek()!.value === '.*' ||
        this.peek()!.value === './')
    ) {
      const op = this.consume().value
      const right = this.parsePow()
      const a = this.expectOctaveValue(left, op)
      const b = this.expectOctaveValue(right, op)
      if (op === '*') {
        left = matrixMultiply(a, b)
      } else if (op === '.*') {
        left = elementwiseBinary(a, b, (x, y) => x * y, '.*')
      } else if (op === '/' || op === './') {
        if (op === '/' && !isScalar(b)) {
          throw new Error("Matrix right division '/' requires a scalar divisor (use './' for element-wise)")
        }
        left = elementwiseBinary(
          a,
          b,
          (x, y) => {
            if (y === 0) throw new Error('Division by zero')
            return x / y
          },
          op,
        )
      } else if (op === '\\') {
        this.solvedLinearDelta += 1
        left = solveLinearSystem(a, b)
      }
    }
    return left
  }

  private parsePow(): RuntimeVal {
    const base = this.parseUnary()
    if (this.peek()?.type === 'op' && (this.peek()!.value === '^' || this.peek()!.value === '.^')) {
      const op = this.consume().value
      const exp = this.parsePow()
      const a = this.expectOctaveValue(base, op)
      const b = this.expectOctaveValue(exp, op)
      if (op === '.^') {
        return elementwiseBinary(a, b, (x, y) => Math.pow(x, y), '.^')
      }
      return matrixPower(a, b)
    }
    return base
  }

  private parseUnary(): RuntimeVal {
    if (this.peek()?.type === 'op' && (this.peek()!.value === '+' || this.peek()!.value === '-')) {
      const op = this.consume().value
      const inner = this.expectOctaveValue(this.parseUnary(), `unary ${op}`)
      if (op === '+') return inner
      return elementwiseBinary({ kind: 'scalar', value: -1 }, inner, (x, y) => x * y, '*')
    }
    return this.parsePostfix()
  }

  private parsePostfix(): RuntimeVal {
    const first = this.peek()
    if (first?.type === 'ident' && this.peek(1)?.type === 'lparen' && ALL_BUILTINS.has(first.value)) {
      const funcName = this.consume().value
      this.consume() // (
      const args = this.parseArgList()
      let val: RuntimeVal = this.callBuiltin(funcName, args)
      while (this.peek()?.type === 'transpose' || this.peek()?.type === 'lparen') {
        if (this.peek()?.type === 'transpose') {
          this.consume()
          val = matrixTranspose(this.expectOctaveValue(val, "transpose (')"))
        } else {
          this.consume() // (
          const idxArgs = this.parseArgList()
          this.indexedDelta += 1
          val = indexMatrix(this.expectOctaveValue(val, 'indexing'), idxArgs)
        }
      }
      return val
    }

    let val = this.parsePrimary()
    while (this.peek()?.type === 'transpose' || this.peek()?.type === 'lparen') {
      if (this.peek()?.type === 'transpose') {
        this.consume()
        val = matrixTranspose(this.expectOctaveValue(val, "transpose (')"))
      } else {
        this.consume() // (
        const args = this.parseArgList()
        this.indexedDelta += 1
        val = indexMatrix(this.expectOctaveValue(val, 'indexing'), args)
      }
    }
    return val
  }

  private parseArgList(): RuntimeVal[] {
    const args: RuntimeVal[] = []
    if (this.peek()?.type === 'rparen') {
      this.consume()
      return args
    }
    while (true) {
      args.push(this.parseExpr())
      if (this.peek()?.type === 'comma') {
        this.consume()
        continue
      }
      if (this.peek()?.type === 'rparen') {
        this.consume()
        return args
      }
      throw new Error('Expected "," or ")" in argument list')
    }
  }

  private parsePrimary(): RuntimeVal {
    const tok = this.peek()
    if (!tok) {
      throw new Error('Unexpected end of expression')
    }
    if (tok.type === 'number') {
      this.consume()
      return { kind: 'scalar', value: Number(tok.value) }
    }
    if (tok.type === 'string') {
      this.consume()
      return { kind: 'string', value: tok.value }
    }
    if (tok.type === 'lparen') {
      this.consume()
      const inner = this.parseExpr()
      if (this.peek()?.type !== 'rparen') {
        throw new Error('Missing closing parenthesis ")"')
      }
      this.consume()
      return inner
    }
    if (tok.type === 'lbracket') {
      return this.parseMatrixLiteral()
    }
    if (tok.type === 'ident') {
      this.consume()
      if (Object.prototype.hasOwnProperty.call(this.variables, tok.value)) {
        return this.variables[tok.value]
      }
      if (Object.prototype.hasOwnProperty.call(BUILTIN_CONSTANTS, tok.value)) {
        return { kind: 'scalar', value: BUILTIN_CONSTANTS[tok.value] }
      }
      throw new Error(`Undefined variable or function "${tok.value}"`)
    }
    throw new Error(`Unexpected token "${tok.value}"`)
  }

  private parseMatrixLiteral(): OctaveValue {
    this.consume() // [
    if (this.peek()?.type === 'rbracket') {
      this.consume()
      throw new Error('Empty matrix [] is not supported')
    }

    const rows: OctaveValue[][] = []
    let currentRow: OctaveValue[] = []

    while (this.pos < this.tokens.length) {
      const next = this.peek()!
      if (next.type === 'rbracket') {
        this.consume()
        if (currentRow.length > 0) rows.push(currentRow)
        break
      }
      if (next.type === 'semicolon') {
        this.consume()
        if (currentRow.length > 0) {
          rows.push(currentRow)
          currentRow = []
        }
        continue
      }
      if (next.type === 'comma') {
        this.consume()
        continue
      }

      const item = this.expectOctaveValue(this.parseMatrixElement(), 'matrix literal')
      currentRow.push(item)
    }

    if (rows.length === 0) {
      throw new Error('Empty matrix [] is not supported')
    }

    // Assemble blocks horizontally per row, then vertically across rows
    const rowBlocks = rows.map((rowItems) => {
      const first = toMatrix(rowItems[0])
      const targetRows = first.rows
      const assembled: number[][] = first.data.map((r) => [...r])
      for (let i = 1; i < rowItems.length; i++) {
        const block = toMatrix(rowItems[i])
        if (block.rows !== targetRows) {
          throw new Error(`Horizontal concatenation dimension mismatch: expected ${targetRows} rows, got ${block.rows}`)
        }
        for (let r = 0; r < targetRows; r++) {
          assembled[r].push(...block.data[r])
        }
      }
      return assembled
    })

    const totalCols = rowBlocks[0][0].length
    const finalData: number[][] = []
    for (const block of rowBlocks) {
      if (block[0].length !== totalCols) {
        throw new Error(`Vertical concatenation dimension mismatch: expected ${totalCols} columns, got ${block[0].length}`)
      }
      finalData.push(...block)
    }

    return normalizeValue(finalData.length, totalCols, finalData)
  }

  private parseMatrixElement(): RuntimeVal {
    // Inside [...], parse an element until comma, semicolon, rbracket, or a space-separated next element
    // Use standard parseExpr, but note that unary +/- after space starts a new element if not followed by space!
    // Simple approach: parseExpr handles `1+2`, `0:0.1:1`, `sin(0)`, `-2`.
    // If there is a space before `-` or `+` AND no space after it (e.g. `[1 -2]`), stop before `-` so `-2` is the next element.
    return this.parseMatrixColon()
  }

  private parseMatrixColon(): RuntimeVal {
    const start = this.parseMatrixAdd()
    if (this.peek()?.type !== 'colon') return start
    this.consume()
    const mid = this.expectOctaveValue(this.parseMatrixAdd(), 'colon range')
    if (this.peek()?.type === 'colon') {
      this.consume()
      const stop = this.expectOctaveValue(this.parseMatrixAdd(), 'colon range')
      return buildColonRange(getScalar(this.expectOctaveValue(start, 'colon range')), getScalar(mid), getScalar(stop))
    }
    return buildColonRange(getScalar(this.expectOctaveValue(start, 'colon range')), 1, getScalar(mid))
  }

  private parseMatrixAdd(): RuntimeVal {
    let left = this.parseMul()
    while (this.peek()?.type === 'op' && (this.peek()!.value === '+' || this.peek()!.value === '-')) {
      const opTok = this.peek()!
      const afterTok = this.peek(1)
      // In `[1 -2]`, space before `-` and no space after `-` means `-2` is a separate element!
      if (opTok.spaceBefore && afterTok && !afterTok.spaceBefore) {
        break
      }
      this.consume()
      const right = this.parseMul()
      const a = this.expectOctaveValue(left, opTok.value)
      const b = this.expectOctaveValue(right, opTok.value)
      left = elementwiseBinary(a, b, opTok.value === '+' ? (x, y) => x + y : (x, y) => x - y, opTok.value)
    }
    return left
  }

  private callBuiltin(name: string, args: RuntimeVal[]): RuntimeVal {
    if (Object.prototype.hasOwnProperty.call(ELEMENTWISE_MATH_FUNCS, name)) {
      if (args.length !== 1) throw new Error(`${name}() requires exactly 1 argument`)
      this.mathFuncDelta += 1
      const fn = ELEMENTWISE_MATH_FUNCS[name]
      const val = this.expectOctaveValue(args[0], `${name}()`)
      if (val.kind === 'scalar') {
        return { kind: 'scalar', value: fn(val.value) }
      }
      const data = val.data.map((row) => row.map((v) => fn(v)))
      return normalizeValue(val.rows, val.cols, data)
    }

    switch (name) {
      case 'linspace': {
        if (args.length < 2 || args.length > 3) {
          throw new Error('linspace(a, b, [n]) requires 2 or 3 arguments')
        }
        const a = getScalar(this.expectOctaveValue(args[0], 'linspace'))
        const b = getScalar(this.expectOctaveValue(args[1], 'linspace'))
        const n = args.length === 3 ? getScalar(this.expectOctaveValue(args[2], 'linspace')) : 100
        if (!Number.isInteger(n) || n < 1 || n > MAX_VECTOR_LENGTH) {
          throw new Error(`linspace count must be an integer between 1 and ${MAX_VECTOR_LENGTH}`)
        }
        if (n === 1) return { kind: 'scalar', value: b }
        const row = Array.from({ length: n }, (_, i) => a + ((b - a) * i) / (n - 1))
        return normalizeValue(1, n, [row])
      }

      case 'zeros':
      case 'ones': {
        if (args.length < 1 || args.length > 2) {
          throw new Error(`${name}(m, [n]) requires 1 or 2 arguments`)
        }
        const r = getScalar(this.expectOctaveValue(args[0], name))
        const c = args.length === 2 ? getScalar(this.expectOctaveValue(args[1], name)) : r
        if (!Number.isInteger(r) || !Number.isInteger(c)) {
          throw new Error(`${name}() dimensions must be integers`)
        }
        assertBounds(r, c)
        const fill = name === 'ones' ? 1 : 0
        const data = Array.from({ length: r }, () => Array.from({ length: c }, () => fill))
        return normalizeValue(r, c, data)
      }

      case 'eye': {
        if (args.length < 1 || args.length > 2) {
          throw new Error('eye(m, [n]) requires 1 or 2 arguments')
        }
        const r = getScalar(this.expectOctaveValue(args[0], 'eye'))
        const c = args.length === 2 ? getScalar(this.expectOctaveValue(args[1], 'eye')) : r
        if (!Number.isInteger(r) || !Number.isInteger(c)) {
          throw new Error('eye() dimensions must be integers')
        }
        assertBounds(r, c)
        const data = Array.from({ length: r }, (_, ri) =>
          Array.from({ length: c }, (_, ci) => (ri === ci ? 1 : 0)),
        )
        return normalizeValue(r, c, data)
      }

      case 'size': {
        if (args.length < 1 || args.length > 2) {
          throw new Error('size(A, [dim]) requires 1 or 2 arguments')
        }
        const m = toMatrix(this.expectOctaveValue(args[0], 'size'))
        if (args.length === 2) {
          const dim = getScalar(this.expectOctaveValue(args[1], 'size'))
          if (dim === 1) return { kind: 'scalar', value: m.rows }
          if (dim === 2) return { kind: 'scalar', value: m.cols }
          throw new Error('size(A, dim) requires dim to be 1 or 2')
        }
        return normalizeValue(1, 2, [[m.rows, m.cols]])
      }

      case 'length': {
        if (args.length !== 1) throw new Error('length(v) requires 1 argument')
        const m = toMatrix(this.expectOctaveValue(args[0], 'length'))
        return { kind: 'scalar', value: Math.max(m.rows, m.cols) }
      }

      case 'sum':
      case 'mean':
      case 'min':
      case 'max': {
        if (args.length !== 1) throw new Error(`${name}(v) requires 1 argument`)
        this.mathFuncDelta += 1
        const m = toMatrix(this.expectOctaveValue(args[0], name))
        const flat = m.data.flat()
        if (name === 'sum') return { kind: 'scalar', value: flat.reduce((a, b) => a + b, 0) }
        if (name === 'mean') return { kind: 'scalar', value: flat.reduce((a, b) => a + b, 0) / flat.length }
        if (name === 'min') return { kind: 'scalar', value: Math.min(...flat) }
        return { kind: 'scalar', value: Math.max(...flat) }
      }

      case 'det': {
        if (args.length !== 1) throw new Error('det(A) requires 1 argument')
        const m = toMatrix(this.expectOctaveValue(args[0], 'det'))
        if (m.rows !== m.cols) throw new Error('det(A) requires a square matrix')
        const d = mathDet(m.data)
        return { kind: 'scalar', value: Number(d) }
      }

      case 'inv': {
        if (args.length !== 1) throw new Error('inv(A) requires 1 argument')
        const m = toMatrix(this.expectOctaveValue(args[0], 'inv'))
        if (m.rows !== m.cols) throw new Error('inv(A) requires a square matrix')
        const d = mathDet(m.data)
        if (typeof d !== 'number' || Math.abs(d) < 1e-12) {
          throw new Error('Matrix is singular to working precision')
        }
        const invData = mathInv(m.data) as number[][]
        return normalizeValue(m.rows, m.cols, invData)
      }

      case 'plot': {
        if (args.length === 1) {
          const y = extract1DArray(this.expectOctaveValue(args[0], 'plot'), 'y')
          const x = y.map((_, idx) => idx + 1)
          this.plot = { x, y, title: '', xlabel: '', ylabel: '' }
          this.plotDelta += 1
          return { kind: 'void' }
        }
        if (args.length === 2) {
          const x = extract1DArray(this.expectOctaveValue(args[0], 'plot'), 'x')
          const y = extract1DArray(this.expectOctaveValue(args[1], 'plot'), 'y')
          if (x.length !== y.length) {
            throw new Error(`Vectors must be the same length for plot(x, y): ${x.length} vs ${y.length}`)
          }
          this.plot = { x, y, title: '', xlabel: '', ylabel: '' }
          this.plotDelta += 1
          return { kind: 'void' }
        }
        throw new Error('plot() requires 1 or 2 vector arguments: plot(x, y) or plot(y)')
      }

      case 'xlabel':
      case 'ylabel':
      case 'title': {
        if (args.length !== 1 || args[0].kind !== 'string') {
          throw new Error(`${name}('...') requires a single string argument`)
        }
        const current = this.plot ?? { x: [], y: [], title: '', xlabel: '', ylabel: '' }
        this.plot = { ...current, [name]: args[0].value }
        return { kind: 'void' }
      }

      default:
        throw new Error(`Unknown function "${name}"`)
    }
  }
}

export function evaluateOctaveCommand(
  input: string,
  prevVariables: Record<string, OctaveValue>,
  prevPlot: OctavePlotData | null,
): EvalResult {
  const trimmed = input.trim()
  if (trimmed.length === 0) {
    return {
      ok: true,
      output: '',
      error: '',
      variables: prevVariables,
      lastResult: null,
      plot: prevPlot,
      indexedDelta: 0,
      solvedLinearDelta: 0,
      mathFuncDelta: 0,
      plotDelta: 0,
    }
  }

  if (trimmed.length > MAX_INPUT_LENGTH) {
    return {
      ok: false,
      output: '',
      error: `Command exceeds maximum length (${MAX_INPUT_LENGTH} characters)`,
      variables: prevVariables,
      lastResult: null,
      plot: prevPlot,
      indexedDelta: 0,
      solvedLinearDelta: 0,
      mathFuncDelta: 0,
      plotDelta: 0,
    }
  }

  const nextVars: Record<string, OctaveValue> = { ...prevVariables }
  try {
    const tokens = tokenize(trimmed)
    if (tokens.length === 0) {
      return {
        ok: true,
        output: '',
        error: '',
        variables: prevVariables,
        lastResult: null,
        plot: prevPlot,
        indexedDelta: 0,
        solvedLinearDelta: 0,
        mathFuncDelta: 0,
        plotDelta: 0,
      }
    }

    const parser = new Parser(tokens, nextVars, prevPlot)
    const { lastValue, lastSuppressed } = parser.parseStatements()

    let lastResult: OctaveValue | null = null
    let output = ''
    if (lastValue && (lastValue.kind === 'scalar' || lastValue.kind === 'matrix')) {
      lastResult = lastValue
      if (!lastSuppressed) {
        output = formatOctaveValue(lastValue)
      }
    }

    return {
      ok: true,
      output,
      error: '',
      variables: nextVars,
      lastResult,
      plot: parser.getPlot(),
      indexedDelta: parser.indexedDelta,
      solvedLinearDelta: parser.solvedLinearDelta,
      mathFuncDelta: parser.mathFuncDelta,
      plotDelta: parser.plotDelta,
    }
  } catch (err) {
    return {
      ok: false,
      output: '',
      error: err instanceof Error ? err.message : 'Evaluation error',
      variables: prevVariables,
      lastResult: null,
      plot: prevPlot,
      indexedDelta: 0,
      solvedLinearDelta: 0,
      mathFuncDelta: 0,
      plotDelta: 0,
    }
  }
}

export function evaluateOctaveScript(
  script: string,
  prevVariables: Record<string, OctaveValue>,
  prevPlot: OctavePlotData | null,
): EvalResult {
  const lines = script.split(/\r?\n/)
  if (lines.length > MAX_SCRIPT_LINES) {
    return {
      ok: false,
      output: '',
      error: `Script exceeds maximum line count (${MAX_SCRIPT_LINES} lines)`,
      variables: prevVariables,
      lastResult: null,
      plot: prevPlot,
      indexedDelta: 0,
      solvedLinearDelta: 0,
      mathFuncDelta: 0,
      plotDelta: 0,
    }
  }

  let variables = { ...prevVariables }
  let plot = prevPlot
  let lastResult: OctaveValue | null = null
  const outputs: string[] = []
  let indexedDelta = 0
  let solvedLinearDelta = 0
  let mathFuncDelta = 0
  let plotDelta = 0

  for (let i = 0; i < lines.length; i++) {
    const line = lines[i].trim()
    if (!line || line.startsWith('%')) continue
    const res = evaluateOctaveCommand(line, variables, plot)
    if (!res.ok) {
      return {
        ok: false,
        output: outputs.join('\n'),
        error: `Line ${i + 1}: ${res.error}`,
        variables,
        lastResult,
        plot,
        indexedDelta,
        solvedLinearDelta,
        mathFuncDelta,
        plotDelta,
      }
    }
    variables = res.variables
    plot = res.plot
    if (res.lastResult) lastResult = res.lastResult
    if (res.output) outputs.push(res.output)
    indexedDelta += res.indexedDelta
    solvedLinearDelta += res.solvedLinearDelta
    mathFuncDelta += res.mathFuncDelta
    plotDelta += res.plotDelta
  }

  return {
    ok: true,
    output: outputs.join('\n'),
    error: '',
    variables,
    lastResult,
    plot,
    indexedDelta,
    solvedLinearDelta,
    mathFuncDelta,
    plotDelta,
  }
}
