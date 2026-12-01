import { OCTAVE_T, type FieldMap, type PracticeAction } from '@sherpa/shared'
import { appendRun, err, info, newTerm, out, type TermLine, type TermState } from '../practice/terminal'
import { done, type PracticeBase } from '../practice/types'
import { OctError, Parser, display, isText, scalar, splitStatements, tokenize, type Env, type Mat, type Value } from './octaveLang'

export interface Figure {
  x: number[]
  y: number[]
  xlabel: string | null
  ylabel: string | null
  title: string | null
  grid: boolean
}

export interface OctaveState extends PracticeBase {
  term: TermState
  vars: [string, Value][]
  figure: Figure | null
  lastCommand: string | null
  lastOk: boolean
  whosViewed: boolean
}

export const PROMPT = '>> '

export function initOctave(lessonId: string): OctaveState {
  void lessonId
  return {
    revision: 0,
    lastAction: null,
    term: newTerm(['Practice Command Window · a simulated MATLAB/Octave subset, nothing runs on your computer.', 'Type a command and press Enter. Type help to see what works.']),
    vars: [],
    figure: null,
    lastCommand: null,
    lastOk: true,
    whosViewed: false,
  }
}

const mat = (v: Value | undefined): Mat | null => (v && !isText(v) ? v : null)
const num1 = (v: Value | undefined, fn: string, pos: string): number => {
  const m = mat(v)
  if (!m || m.data.length !== 1) throw new OctError(`${fn}: ${pos} argument must be a scalar`)
  return m.data[0]
}
const map = (v: Value | undefined, f: (x: number) => number, fn: string): Mat => {
  const m = mat(v)
  if (!m) throw new OctError(`Invalid call to ${fn}`)
  return { ...m, data: m.data.map(f) }
}
const reduce = (v: Value | undefined, fn: string, f: (xs: number[]) => number): Mat => {
  const m = mat(v)
  if (!m) throw new OctError(`Invalid call to ${fn}`)
  if (m.rows > 1 && m.cols > 1) {
    const data: number[] = []
    for (let c = 0; c < m.cols; c++) data.push(f(Array.from({ length: m.rows }, (_, r) => m.data[r * m.cols + c])))
    return { rows: 1, cols: m.cols, data }
  }
  return scalar(f(m.data))
}

const HELP = [
  'This practice Command Window understands a small part of the language:',
  '  numbers, vectors [1 2 3], matrices [1 2; 3 4], ranges 1:5 and 0:0.5:2',
  '  + - * / ^  and element-wise  .* ./ .^   transpose  x\'',
  '  pi  sin cos tan exp log sqrt abs round  sum mean max min  length numel size',
  '  linspace zeros ones  disp  plot xlabel ylabel title  grid on  whos  clc  clear',
]

export function reduceOctave(s: OctaveState, a: PracticeAction): OctaveState {
  if (a.target === OCTAVE_T.workspace || a.target === OCTAVE_T.figure) return done(s, a, {})
  if (a.target !== OCTAVE_T.input) return done(s, a, {}, false, 'That control isn’t part of this simulator.')
  if (a.type === 'set_text') return { ...s, term: { ...s.term, draft: (a.value ?? '').slice(0, 300) }, revision: s.revision + 1, lastAction: null }

  const line = (a.value ?? s.term.draft).trim()
  const vars = new Map(s.vars)
  let figure = s.figure ? { ...s.figure } : null
  let whosViewed = s.whosViewed
  let clear = false
  const lines: TermLine[] = []

  const call = (name: string, args: Value[]): Value | null => {
    switch (name) {
      case 'pi':
        return scalar(Math.PI)
      case 'e':
        return scalar(Math.E)
      case 'sin':
      case 'cos':
      case 'tan':
      case 'exp':
      case 'sqrt':
      case 'abs':
      case 'round':
      case 'floor':
      case 'ceil':
        return map(args[0], Math[name], name)
      case 'log':
        return map(args[0], Math.log, name)
      case 'sum':
        return reduce(args[0], name, (xs) => xs.reduce((p, x) => p + x, 0))
      case 'mean':
        return reduce(args[0], name, (xs) => xs.reduce((p, x) => p + x, 0) / (xs.length || NaN))
      case 'max':
        return reduce(args[0], name, (xs) => Math.max(...xs))
      case 'min':
        return reduce(args[0], name, (xs) => Math.min(...xs))
      case 'length': {
        const m = mat(args[0])
        return scalar(m ? (m.data.length ? Math.max(m.rows, m.cols) : 0) : 0)
      }
      case 'numel':
        return scalar(mat(args[0])?.data.length ?? 0)
      case 'size': {
        const m = mat(args[0])
        if (!m) throw new OctError('Invalid call to size')
        return { rows: 1, cols: 2, data: [m.rows, m.cols] }
      }
      case 'linspace': {
        if (args.length < 2) throw new OctError('Invalid call to linspace — try linspace(0, 10, 5)')
        const lo = num1(args[0], name, 'first')
        const hi = num1(args[1], name, 'second')
        const n = args[2] ? num1(args[2], name, 'third') : 100
        if (n < 1 || n > 100_000) throw new OctError('linspace: N must be between 1 and 100000 here')
        const data = n === 1 ? [hi] : Array.from({ length: n }, (_, k) => lo + ((hi - lo) * k) / (n - 1))
        return { rows: 1, cols: n, data }
      }
      case 'zeros':
      case 'ones': {
        const r = args[0] ? num1(args[0], name, 'first') : 1
        const c = args[1] ? num1(args[1], name, 'second') : r
        if (r * c > 100_000) throw new OctError(`${name}: too large for this practice window`)
        return { rows: r, cols: c, data: Array(r * c).fill(name === 'ones' ? 1 : 0) }
      }
      case 'disp': {
        const v = args[0]
        if (!v) throw new OctError('Invalid call to disp')
        if (isText(v)) lines.push(out(v.text))
        else display('x', v).slice(isScalarLike(v) ? 0 : 2).forEach((l) => lines.push(out(isScalarLike(v) ? l.replace(/^x = /, '') : l)))
        return null
      }
      case 'plot': {
        const [p, q] = args.map(mat)
        if (!p) throw new OctError('Invalid call to plot — try plot(x, y)')
        const y = q ?? p
        const x = q ? p : { rows: 1, cols: y.data.length, data: y.data.map((_, k) => k + 1) }
        if (x.data.length !== y.data.length) throw new OctError(`plot: vectors must be the same length (x has ${x.data.length}, y has ${y.data.length})`)
        figure = { x: x.data, y: y.data, xlabel: figure?.xlabel ?? null, ylabel: figure?.ylabel ?? null, title: figure?.title ?? null, grid: figure?.grid ?? false }
        return null
      }
      case 'xlabel':
      case 'ylabel':
      case 'title': {
        const t = args[0]
        if (!t || !isText(t)) throw new OctError(`${name}: the label must be text in quotes, e.g. ${name}('Time (s)')`)
        figure = { ...(figure ?? { x: [], y: [], xlabel: null, ylabel: null, title: null, grid: false }), [name]: t.text.slice(0, 80) }
        return null
      }
      default:
        throw new OctError(`'${name}' undefined`)
    }
  }
  const env: Env = { vars, call }

  let ok = true
  let message: string | undefined
  try {
    const command = (text: string): boolean => {
      if (text === 'clc') clear = true
      else if (text === 'help') HELP.forEach((l) => lines.push(out(l)))
      else if (text === 'whos' || text === 'who') {
        whosViewed = true
        if (!vars.size) lines.push(info('(the workspace is empty)'))
        else {
          lines.push(out('Variables visible from the current scope:'), out(''), out('  Name        Size        Class'), out('  ====        ====        ====='))
          ;[...vars.entries()].forEach(([n, v]) => lines.push(out(`  ${n.padEnd(12)}${(isText(v) ? `1x${v.text.length}` : `${v.rows}x${v.cols}`).padEnd(12)}${isText(v) ? 'char' : 'double'}`)))
        }
      } else if (text === 'clear' || text === 'clear all') vars.clear()
      else if (/^grid\s+(on|off)$/.test(text)) {
        if (!figure) throw new OctError('there is no figure yet — plot something first')
        figure = { ...figure, grid: text.endsWith('on') }
      } else if (text === 'close' || text === 'close all') figure = null
      else if (text === 'figure' || text === 'hold on' || text === 'hold off') {
        // accepted, no visible effect in this practice window
      } else return false
      return true
    }
    {
      for (const stmt of splitStatements(line)) {
        if (command(stmt.text.replace(/\s+/g, ' '))) continue
        const toks = tokenize(stmt.text)
        let name = 'ans'
        let body = toks
        if (toks.length >= 2 && toks[0].t === 'id' && toks[1].t === 'op' && toks[1].v === '=') {
          name = toks[0].v
          body = toks.slice(2)
          if (['pi', 'sin', 'cos', 'plot', 'sum'].includes(name)) throw new OctError(`naming a variable ${name} hides the built-in ${name}; pick another name`)
        }
        const voidCall = body.length > 1 && body[0].t === 'id' && VOID.has(String(body[0].v)) && body[1].t === 'op' && body[1].v === '('
        if (voidCall) {
          if (name !== 'ans') throw new OctError(`${body[0].v}() doesn't return a value, so it can't be assigned to ${name}`)
          const p = new Parser(body.slice(1), env)
          const args = p.args()
          if (!p.atEnd()) throw new OctError(`parse error near '${(p.peek() as { v: unknown }).v}'`)
          call(body[0].v as string, args)
          continue
        }
        const parser = new Parser(body, env)
        const v = parser.expr()
        if (!parser.atEnd()) throw new OctError(`parse error near '${(parser.peek() as { v: unknown }).v}'`)
        vars.set(name, v)
        if (!stmt.quiet) display(name, v).forEach((l) => lines.push(out(l)))
      }
    }
  } catch (e) {
    if (!(e instanceof OctError)) throw e
    ok = false
    message = `error: ${e.message}`
    lines.push(err(message))
    if (/nonconformant|Use \.\^/.test(e.message)) lines.push(info('hint: * and ^ are matrix operations. Put a dot in front (.* ./ .^) to work element by element.'))
  }
  // A failed line leaves the workspace untouched, like Octave does for the failing statement.
  return done(
    s,
    a,
    {
      term: appendRun(s.term, PROMPT, line, lines, clear),
      vars: ok ? [...vars.entries()] : s.vars,
      figure: ok ? figure : s.figure,
      lastCommand: line.replace(/\s+/g, ' ').slice(0, 80) || null,
      lastOk: ok,
      whosViewed,
    },
    ok,
    message,
  )
}

const VOID = new Set(['plot', 'xlabel', 'ylabel', 'title', 'disp'])
const isScalarLike = (v: Value) => !isText(v) && v.rows * v.cols === 1

export function octaveFields(s: OctaveState): FieldMap {
  const vars = new Map(s.vars)
  const m = (n: string) => {
    const v = vars.get(n)
    return v && !isText(v) ? v : null
  }
  const sc = (n: string) => {
    const v = m(n)
    return v && v.data.length === 1 ? round(v.data[0]) : null
  }
  const ans = vars.get('ans')
  const kind = !ans ? 'none' : isText(ans) ? 'text' : ans.data.length === 1 ? 'scalar' : ans.rows === 1 || ans.cols === 1 ? 'vector' : 'matrix'
  const ansMat = ans && !isText(ans) ? ans : null
  const x = m('x')
  const y = m('y')
  const A = m('A')
  return {
    lastCommand: s.lastCommand,
    lastCommandOk: s.lastOk,
    'lastResult.kind': kind,
    'lastResult.value': ansMat && ansMat.data.length === 1 ? round(ansMat.data[0]) : null,
    'lastResult.length': ansMat?.data.length ?? 0,
    'lastResult.sum': ansMat ? round(ansMat.data.reduce((p, q) => p + q, 0)) : null,
    'workspace.count': vars.size,
    'whos.viewed': s.whosViewed,
    'var.a': sc('a'),
    'var.b': sc('b'),
    'var.x.length': x?.data.length ?? 0,
    'var.x.max': x && x.data.length ? round(Math.max(...x.data)) : null,
    'var.y.length': y?.data.length ?? 0,
    'var.y.sum': y ? round(y.data.reduce((p, q) => p + q, 0)) : null,
    'matrixA.rows': A?.rows ?? 0,
    'matrixA.cols': A?.cols ?? 0,
    'figure.open': s.figure !== null,
    'figure.points': s.figure?.x.length ?? 0,
    'figure.xlabel': s.figure?.xlabel ?? null,
    'figure.ylabel': s.figure?.ylabel ?? null,
    'figure.title': s.figure?.title ?? null,
  }
}

const round = (x: number) => (Number.isFinite(x) ? Math.round(x * 1e6) / 1e6 : 0)
