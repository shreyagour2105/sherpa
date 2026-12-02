/**
 * A tiny, safe interpreter for a beginner subset of Python 3.
 * Hand-written tokenizer and parser; never uses eval or Function.
 */

export type PyVal =
  | { k: 'int'; v: number }
  | { k: 'float'; v: number }
  | { k: 'str'; v: string }
  | { k: 'bool'; v: boolean }
  | { k: 'none' }
  | { k: 'list'; v: PyVal[] }

export class PyError extends Error {
  kind: 'NameError' | 'TypeError' | 'SyntaxError' | 'IndexError' | 'ValueError' | 'ZeroDivisionError' | 'AttributeError'
  constructor(kind: PyError['kind'], message: string) {
    super(message)
    this.kind = kind
  }
}

export const NONE: PyVal = { k: 'none' }
const int = (v: number): PyVal => ({ k: 'int', v })
const float = (v: number): PyVal => ({ k: 'float', v })
const str = (v: string): PyVal => ({ k: 'str', v })
const bool = (v: boolean): PyVal => ({ k: 'bool', v })

export const typeName = (x: PyVal) => (x.k === 'none' ? 'NoneType' : x.k)

function fmtFloat(v: number) {
  if (!Number.isFinite(v)) return Number.isNaN(v) ? 'nan' : v > 0 ? 'inf' : '-inf'
  if (Number.isInteger(v) && Math.abs(v) < 1e16) return v.toFixed(1)
  const s = String(Number(v.toPrecision(15)))
  return s.includes('e') ? s.replace('e+', 'e+').replace(/e(-?)(\d)$/, 'e$10$2') : s
}

export function repr(x: PyVal): string {
  switch (x.k) {
    case 'int':
      return String(x.v)
    case 'float':
      return fmtFloat(x.v)
    case 'str':
      return x.v.includes("'") && !x.v.includes('"') ? `"${x.v}"` : `'${x.v.replace(/'/g, "\\'")}'`
    case 'bool':
      return x.v ? 'True' : 'False'
    case 'none':
      return 'None'
    case 'list':
      return `[${x.v.map(repr).join(', ')}]`
  }
}
export const toStr = (x: PyVal) => (x.k === 'str' ? x.v : repr(x))

export function truthy(x: PyVal): boolean {
  switch (x.k) {
    case 'int':
    case 'float':
      return x.v !== 0
    case 'str':
      return x.v.length > 0
    case 'bool':
      return x.v
    case 'none':
      return false
    case 'list':
      return x.v.length > 0
  }
}

type Tok = { t: 'num'; v: string } | { t: 'str'; v: string; f: boolean } | { t: 'name'; v: string } | { t: 'op'; v: string }
const OPS = ['**', '//', '==', '!=', '<=', '>=', '+=', '-=', '*=', '+', '-', '*', '/', '%', '<', '>', '=', '(', ')', '[', ']', ',', ':', '.', '{', '}']

export function tokenize(src: string): Tok[] {
  const out: Tok[] = []
  let i = 0
  while (i < src.length) {
    const ch = src[i]
    if (ch === ' ' || ch === '\t') {
      i++
      continue
    }
    if (ch === '#') break
    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(src[i + 1] ?? ''))) {
      const m = /^(\d+\.?\d*|\.\d+)(e[+-]?\d+)?/i.exec(src.slice(i))!
      out.push({ t: 'num', v: m[0] })
      i += m[0].length
      continue
    }
    const fpre = (ch === 'f' || ch === 'F') && (src[i + 1] === '"' || src[i + 1] === "'")
    if (ch === '"' || ch === "'" || fpre) {
      const q = fpre ? src[i + 1] : ch
      let j = i + (fpre ? 2 : 1)
      let v = ''
      while (j < src.length && src[j] !== q) {
        if (src[j] === '\\' && j + 1 < src.length) {
          const e = src[j + 1]
          v += e === 'n' ? '\n' : e === 't' ? '\t' : e
          j += 2
        } else v += src[j++]
      }
      if (j >= src.length) throw new PyError('SyntaxError', 'unterminated string literal')
      out.push({ t: 'str', v, f: fpre })
      i = j + 1
      continue
    }
    if (/[A-Za-z_]/.test(ch)) {
      const m = /^[A-Za-z_]\w*/.exec(src.slice(i))!
      out.push({ t: 'name', v: m[0] })
      i += m[0].length
      continue
    }
    const op = OPS.find((o) => src.startsWith(o, i))
    if (!op) throw new PyError('SyntaxError', `invalid character '${ch}'`)
    out.push({ t: 'op', v: op })
    i += op.length
  }
  return out
}

export interface Scope {
  vars: Map<string, PyVal>
  print: (text: string) => void
}

const num = (x: PyVal): number | null => (x.k === 'int' || x.k === 'float' ? x.v : x.k === 'bool' ? +x.v : null)
const isNum = (x: PyVal) => x.k === 'int' || x.k === 'float' || x.k === 'bool'

function arith(op: string, a: PyVal, b: PyVal): PyVal {
  if (op === '+' && a.k === 'str' && b.k === 'str') return str(a.v + b.v)
  if (op === '+' && a.k === 'list' && b.k === 'list') return { k: 'list', v: [...a.v, ...b.v] }
  if (op === '*' && a.k === 'str' && b.k === 'int') return str(a.v.repeat(Math.max(0, b.v)))
  if (op === '*' && a.k === 'list' && b.k === 'int') return { k: 'list', v: Array.from({ length: Math.max(0, b.v) }, () => a.v).flat() }
  if (!isNum(a) || !isNum(b)) {
    if (op === '+' && a.k === 'str') throw new PyError('TypeError', `can only concatenate str (not "${typeName(b)}") to str`)
    throw new PyError('TypeError', `unsupported operand type(s) for ${op}: '${typeName(a)}' and '${typeName(b)}'`)
  }
  const x = num(a)!
  const y = num(b)!
  const bothInt = a.k !== 'float' && b.k !== 'float'
  switch (op) {
    case '+':
      return bothInt ? int(x + y) : float(x + y)
    case '-':
      return bothInt ? int(x - y) : float(x - y)
    case '*':
      return bothInt ? int(x * y) : float(x * y)
    case '/':
      if (y === 0) throw new PyError('ZeroDivisionError', 'division by zero')
      return float(x / y)
    case '//':
      if (y === 0) throw new PyError('ZeroDivisionError', 'integer division or modulo by zero')
      return bothInt ? int(Math.floor(x / y)) : float(Math.floor(x / y))
    case '%':
      if (y === 0) throw new PyError('ZeroDivisionError', 'integer modulo by zero')
      return bothInt ? int(((x % y) + y) % y) : float(((x % y) + y) % y)
    case '**':
      return bothInt && y >= 0 ? int(x ** y) : float(x ** y)
  }
  throw new PyError('SyntaxError', 'invalid syntax')
}

function compare(op: string, a: PyVal, b: PyVal): boolean {
  if (op === '==') return eqv(a, b)
  if (op === '!=') return !eqv(a, b)
  if (op === 'in') {
    if (b.k === 'list') return b.v.some((x) => eqv(x, a))
    if (b.k === 'str' && a.k === 'str') return b.v.includes(a.v)
    throw new PyError('TypeError', `argument of type '${typeName(b)}' is not iterable`)
  }
  let x: number | string
  let y: number | string
  if (isNum(a) && isNum(b)) [x, y] = [num(a)!, num(b)!]
  else if (a.k === 'str' && b.k === 'str') [x, y] = [a.v, b.v]
  else throw new PyError('TypeError', `'${op}' not supported between instances of '${typeName(a)}' and '${typeName(b)}'`)
  return op === '<' ? x < y : op === '<=' ? x <= y : op === '>' ? x > y : x >= y
}
function eqv(a: PyVal, b: PyVal): boolean {
  if (isNum(a) && isNum(b)) return num(a) === num(b)
  if (a.k !== b.k) return false
  if (a.k === 'list' && b.k === 'list') return a.v.length === b.v.length && a.v.every((x, i) => eqv(x, b.v[i]))
  if (a.k === 'none') return true
  return (a as { v: unknown }).v === (b as { v: unknown }).v
}

function iterate(x: PyVal): PyVal[] {
  if (x.k === 'list') return x.v
  if (x.k === 'str') return [...x.v].map(str)
  throw new PyError('TypeError', `'${typeName(x)}' object is not iterable`)
}

export class Parser {
  i = 0
  toks: Tok[]
  scope: Scope
  constructor(toks: Tok[], scope: Scope) {
    this.toks = toks
    this.scope = scope
  }
  peek(o = 0) {
    return this.toks[this.i + o]
  }
  isOp(v: string, o = 0) {
    const t = this.peek(o)
    return t?.t === 'op' && t.v === v
  }
  isName(v: string, o = 0) {
    const t = this.peek(o)
    return t?.t === 'name' && t.v === v
  }
  eat(v: string) {
    if (!this.isOp(v)) throw new PyError('SyntaxError', v === ')' ? "'(' was never closed" : v === ']' ? "'[' was never closed" : 'invalid syntax')
    this.i++
  }
  atEnd() {
    return this.i >= this.toks.length
  }
  expr(): PyVal {
    return this.or()
  }
  or(): PyVal {
    let l = this.and()
    while (this.isName('or')) {
      this.i++
      const r = this.and()
      l = truthy(l) ? l : r
    }
    return l
  }
  and(): PyVal {
    let l = this.not()
    while (this.isName('and')) {
      this.i++
      const r = this.not()
      l = truthy(l) ? r : l
    }
    return l
  }
  not(): PyVal {
    if (this.isName('not')) {
      this.i++
      return bool(!truthy(this.not()))
    }
    return this.cmp()
  }
  cmp(): PyVal {
    let l = this.sum()
    let result: boolean | null = null
    for (;;) {
      const t = this.peek()
      let op: string | null = null
      if (t?.t === 'op' && ['==', '!=', '<', '<=', '>', '>='].includes(t.v)) op = t.v
      else if (this.isName('in')) op = 'in'
      else if (this.isName('not') && this.isName('in', 1)) op = 'not in'
      if (!op) break
      this.i += op === 'not in' ? 2 : 1
      const r = this.sum()
      const ok = op === 'not in' ? !compare('in', l, r) : compare(op, l, r)
      result = (result ?? true) && ok
      l = r
    }
    return result === null ? l : bool(result)
  }
  sum(): PyVal {
    let l = this.term()
    while (this.isOp('+') || this.isOp('-')) {
      const op = (this.peek() as { v: string }).v
      this.i++
      l = arith(op, l, this.term())
    }
    return l
  }
  term(): PyVal {
    let l = this.unary()
    while (this.isOp('*') || this.isOp('/') || this.isOp('//') || this.isOp('%')) {
      const op = (this.peek() as { v: string }).v
      this.i++
      l = arith(op, l, this.unary())
    }
    return l
  }
  unary(): PyVal {
    if (this.isOp('-')) {
      this.i++
      const v = this.unary()
      if (!isNum(v)) throw new PyError('TypeError', `bad operand type for unary -: '${typeName(v)}'`)
      return v.k === 'float' ? float(-v.v) : int(-num(v)!)
    }
    if (this.isOp('+')) {
      this.i++
      return this.unary()
    }
    return this.power()
  }
  power(): PyVal {
    const b = this.postfix()
    if (this.isOp('**')) {
      this.i++
      return arith('**', b, this.unary())
    }
    return b
  }
  callArgs(): PyVal[] {
    this.eat('(')
    const args: PyVal[] = []
    while (!this.isOp(')')) {
      if (this.atEnd()) throw new PyError('SyntaxError', "'(' was never closed")
      args.push(this.expr())
      if (this.isOp(',')) this.i++
      else if (!this.isOp(')')) throw new PyError('SyntaxError', 'invalid syntax. Perhaps you forgot a comma?')
    }
    this.i++
    return args
  }
  postfix(): PyVal {
    const t = this.peek()
    // Built-in function calls by name
    if (t?.t === 'name' && this.isOp('(', 1) && !this.scope.vars.has(t.v)) {
      this.i++
      return this.trailers(builtin(t.v, this.callArgs(), this.scope))
    }
    return this.trailers(this.atom())
  }
  trailers(v: PyVal): PyVal {
    for (;;) {
      if (this.isOp('[')) {
        this.i++
        let lo: PyVal | null = null
        let hi: PyVal | null = null
        let slice = false
        if (!this.isOp(':')) lo = this.expr()
        if (this.isOp(':')) {
          slice = true
          this.i++
          if (!this.isOp(']')) hi = this.expr()
        }
        this.eat(']')
        v = slice ? sliceOf(v, lo, hi) : indexOf(v, lo!)
      } else if (this.isOp('.')) {
        this.i++
        const name = this.peek()
        if (name?.t !== 'name') throw new PyError('SyntaxError', 'invalid syntax')
        this.i++
        const args = this.isOp('(') ? this.callArgs() : null
        if (args === null) throw new PyError('AttributeError', `'${typeName(v)}' object attribute '${name.v}' needs () to call it`)
        v = method(v, name.v, args)
      } else return v
    }
  }
  atom(): PyVal {
    const t = this.peek()
    if (!t) throw new PyError('SyntaxError', 'invalid syntax (the line ends too early)')
    this.i++
    if (t.t === 'num') return /[.eE]/.test(t.v) ? float(Number(t.v)) : int(Number(t.v))
    if (t.t === 'str') {
      let s = t.f ? fstring(t.v, this.scope) : t.v
      // implicit concatenation of adjacent literals
      while (this.peek()?.t === 'str') {
        const n = this.peek() as { v: string; f: boolean }
        this.i++
        s += n.f ? fstring(n.v, this.scope) : n.v
      }
      return str(s)
    }
    if (t.t === 'name') {
      if (t.v === 'True') return bool(true)
      if (t.v === 'False') return bool(false)
      if (t.v === 'None') return NONE
      const v = this.scope.vars.get(t.v)
      if (!v) {
        if (BUILTINS.has(t.v)) throw new PyError('TypeError', `${t.v} is a function — call it with brackets, like ${t.v}(…)`)
        const lower = [...this.scope.vars.keys()].find((k) => k.toLowerCase() === t.v.toLowerCase())
        throw new PyError('NameError', `name '${t.v}' is not defined${lower ? `. Did you mean: '${lower}'?` : ''}`)
      }
      return v
    }
    if (t.v === '(') {
      const v = this.expr()
      this.eat(')')
      return v
    }
    if (t.v === '[') {
      const items: PyVal[] = []
      while (!this.isOp(']')) {
        if (this.atEnd()) throw new PyError('SyntaxError', "'[' was never closed")
        items.push(this.expr())
        if (this.isOp(',')) this.i++
        else if (!this.isOp(']')) throw new PyError('SyntaxError', 'invalid syntax. Perhaps you forgot a comma?')
      }
      this.i++
      return { k: 'list', v: items }
    }
    throw new PyError('SyntaxError', 'invalid syntax')
  }
}

function fstring(src: string, scope: Scope): string {
  return src.replace(/\{([^{}]*)\}/g, (_, e: string) => {
    const p = new Parser(tokenize(e), scope)
    const v = p.expr()
    if (!p.atEnd()) throw new PyError('SyntaxError', 'f-string: invalid syntax')
    return toStr(v)
  })
}

function indexOf(v: PyVal, idx: PyVal): PyVal {
  if (v.k !== 'list' && v.k !== 'str') throw new PyError('TypeError', `'${typeName(v)}' object is not subscriptable`)
  if (idx.k !== 'int') throw new PyError('TypeError', `${v.k} indices must be integers, not ${typeName(idx)}`)
  const n = v.k === 'list' ? v.v.length : v.v.length
  const i = idx.v < 0 ? n + idx.v : idx.v
  if (i < 0 || i >= n) throw new PyError('IndexError', `${v.k === 'list' ? 'list' : 'string'} index out of range (it has ${n} item${n === 1 ? '' : 's'}, numbered 0 to ${n - 1})`)
  return v.k === 'list' ? v.v[i] : str(v.v[i])
}
function sliceOf(v: PyVal, lo: PyVal | null, hi: PyVal | null): PyVal {
  if (v.k !== 'list' && v.k !== 'str') throw new PyError('TypeError', `'${typeName(v)}' object is not subscriptable`)
  const n = v.v.length
  const b = (x: PyVal | null, d: number) => {
    if (!x) return d
    if (x.k !== 'int') throw new PyError('TypeError', 'slice indices must be integers')
    return x.v < 0 ? Math.max(0, n + x.v) : Math.min(n, x.v)
  }
  const [s, e] = [b(lo, 0), b(hi, n)]
  return v.k === 'list' ? { k: 'list', v: v.v.slice(s, e) } : str(v.v.slice(s, e))
}

function method(v: PyVal, name: string, args: PyVal[]): PyVal {
  if (v.k === 'list') {
    if (name === 'append') {
      if (args.length !== 1) throw new PyError('TypeError', `list.append() takes exactly one argument (${args.length} given)`)
      v.v.push(args[0])
      return NONE
    }
    if (name === 'sort') {
      v.v.sort((a, b) => (compare('<', a, b) ? -1 : compare('>', a, b) ? 1 : 0))
      return NONE
    }
    if (name === 'pop') return v.v.length ? v.v.pop()! : (() => { throw new PyError('IndexError', 'pop from empty list') })()
    if (name === 'count') return int(v.v.filter((x) => eqv(x, args[0] ?? NONE)).length)
    if (name === 'index') {
      const i = v.v.findIndex((x) => eqv(x, args[0] ?? NONE))
      if (i < 0) throw new PyError('ValueError', `${repr(args[0] ?? NONE)} is not in list`)
      return int(i)
    }
  }
  if (v.k === 'str') {
    if (name === 'upper') return str(v.v.toUpperCase())
    if (name === 'lower') return str(v.v.toLowerCase())
    if (name === 'strip') return str(v.v.trim())
    if (name === 'title') return str(v.v.replace(/\b\w/g, (c) => c.toUpperCase()))
    if (name === 'replace' && args[0]?.k === 'str' && args[1]?.k === 'str') return str(v.v.split(args[0].v).join(args[1].v))
    if (name === 'split') return { k: 'list', v: (args[0]?.k === 'str' ? v.v.split(args[0].v) : v.v.split(/\s+/).filter(Boolean)).map(str) }
  }
  throw new PyError('AttributeError', `'${typeName(v)}' object has no attribute '${name}'`)
}

const BUILTINS = new Set(['print', 'len', 'sum', 'max', 'min', 'round', 'abs', 'str', 'int', 'float', 'type', 'sorted', 'range', 'list', 'bool', 'input'])

function builtin(name: string, args: PyVal[], scope: Scope): PyVal {
  const one = () => {
    if (args.length !== 1) throw new PyError('TypeError', `${name}() takes exactly one argument (${args.length} given)`)
    return args[0]
  }
  switch (name) {
    case 'print':
      scope.print(args.map(toStr).join(' '))
      return NONE
    case 'len': {
      const x = one()
      if (x.k !== 'list' && x.k !== 'str') throw new PyError('TypeError', `object of type '${typeName(x)}' has no len()`)
      return int(x.v.length)
    }
    case 'sum': {
      const xs = iterate(one())
      return xs.reduce<PyVal>((p, x) => arith('+', p, x), int(0))
    }
    case 'max':
    case 'min': {
      const xs = args.length === 1 ? iterate(args[0]) : args
      if (!xs.length) throw new PyError('ValueError', `${name}() arg is an empty sequence`)
      return xs.reduce((p, x) => (compare(name === 'max' ? '>' : '<', x, p) ? x : p))
    }
    case 'round': {
      const x = args[0]
      if (!x || !isNum(x)) throw new PyError('TypeError', 'round() needs a number')
      const d = args[1]?.k === 'int' ? args[1].v : 0
      const r = Math.round(num(x)! * 10 ** d) / 10 ** d
      return d === 0 ? int(r) : float(r)
    }
    case 'abs': {
      const x = one()
      if (!isNum(x)) throw new PyError('TypeError', `bad operand type for abs(): '${typeName(x)}'`)
      return x.k === 'float' ? float(Math.abs(x.v)) : int(Math.abs(num(x)!))
    }
    case 'str':
      return str(args.length ? toStr(args[0]) : '')
    case 'int': {
      const x = one()
      if (isNum(x)) return int(Math.trunc(num(x)!))
      if (x.k === 'str' && /^\s*[-+]?\d+\s*$/.test(x.v)) return int(parseInt(x.v, 10))
      throw new PyError('ValueError', `invalid literal for int() with base 10: ${repr(x)}`)
    }
    case 'float': {
      const x = one()
      if (isNum(x)) return float(num(x)!)
      if (x.k === 'str' && x.v.trim() !== '' && !Number.isNaN(Number(x.v))) return float(Number(x.v))
      throw new PyError('ValueError', `could not convert string to float: ${repr(x)}`)
    }
    case 'bool':
      return bool(truthy(one()))
    case 'type':
      return str(`<class '${typeName(one())}'>`)
    case 'sorted': {
      const xs = [...iterate(one())]
      xs.sort((a, b) => (compare('<', a, b) ? -1 : compare('>', a, b) ? 1 : 0))
      return { k: 'list', v: xs }
    }
    case 'list':
      return { k: 'list', v: [...iterate(one())] }
    case 'range': {
      const ns = args.map((a) => {
        if (a.k !== 'int') throw new PyError('TypeError', `'${typeName(a)}' object cannot be interpreted as an integer`)
        return a.v
      })
      const [start, stop, step] = ns.length === 1 ? [0, ns[0], 1] : [ns[0], ns[1], ns[2] ?? 1]
      if (step === 0) throw new PyError('ValueError', 'range() arg 3 must not be zero')
      const out: PyVal[] = []
      for (let k = start; step > 0 ? k < stop : k > stop; k += step) {
        out.push(int(k))
        if (out.length > 10_000) throw new PyError('ValueError', 'range too large for this practice prompt')
      }
      return { k: 'list', v: out }
    }
    case 'input':
      throw new PyError('ValueError', 'input() can’t ask questions in this practice prompt — assign a value instead, like name = "Ada"')
  }
  throw new PyError('NameError', `name '${name}' is not defined`)
}

export const deepCopy = (v: PyVal): PyVal => (v.k === 'list' ? { k: 'list', v: v.v.map(deepCopy) } : v)
