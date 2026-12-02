import { PY_T, type FieldMap, type PracticeAction } from '@sherpa/shared'
import { appendRun, err, info, newTerm, out, type TermLine, type TermState } from '../practice/terminal'
import { done, type PracticeBase } from '../practice/types'
import { Parser, PyError, deepCopy, repr, tokenize, truthy, type PyVal, type Scope } from './pyLang'

interface Clause {
  kind: 'if' | 'elif' | 'else' | 'for'
  header: string
  body: string[]
}

export interface PyState extends PracticeBase {
  term: TermState
  vars: [string, PyVal][]
  block: Clause[] | null
  lastCommand: string | null
  lastOk: boolean
  lastError: string
  lastResult: string | null
  lastOutput: string | null
  printed: number
  ifUsed: boolean
  loopUsed: boolean
  loopIterations: number
}

export const promptOf = (s: PyState) => (s.block ? '... ' : '>>> ')

export function initPython(lessonId: string): PyState {
  void lessonId
  return {
    revision: 0,
    lastAction: null,
    term: newTerm(['Python 3 practice prompt · a simulated subset, nothing runs on your computer.', 'Type a line and press Enter. Blocks ending in : continue on the next line; an empty line runs them.']),
    vars: [],
    block: null,
    lastCommand: null,
    lastOk: true,
    lastError: 'none',
    lastResult: null,
    lastOutput: null,
    printed: 0,
    ifUsed: false,
    loopUsed: false,
    loopIterations: 0,
  }
}

const HEADER = /^(if|elif|for|while)\b(.*):\s*(.*)$|^(else)\s*:\s*(.*)$/

interface Run {
  scope: Scope
  printed: string[]
  ifUsed: boolean
  loopUsed: boolean
  iterations: number
}

function evalExpr(text: string, r: Run): PyVal {
  const p = new Parser(tokenize(text), r.scope)
  const v = p.expr()
  if (!p.atEnd()) throw new PyError('SyntaxError', 'invalid syntax')
  return v
}

/** Runs one simple statement; returns the value of a bare expression (for the REPL echo). */
function simple(text: string, r: Run): PyVal | null {
  const t = text.trim()
  if (!t || t === 'pass') return null
  if (/^(def|class|while|import|from|return|try|with|lambda)\b/.test(t)) {
    throw new PyError('SyntaxError', `“${t.split(/\s/)[0]}” isn’t part of this practice prompt yet — the lessons use variables, lists, if and for`)
  }
  const toks = tokenize(t)
  if (toks.length >= 2 && toks[0].t === 'name' && toks[1].t === 'op' && ['=', '+=', '-=', '*='].includes(toks[1].v)) {
    const name = toks[0].v
    if (['True', 'False', 'None', 'if', 'for', 'in', 'and', 'or', 'not', 'print'].includes(name)) throw new PyError('SyntaxError', `cannot assign to ${name}`)
    const p = new Parser(toks.slice(2), r.scope)
    if (p.atEnd()) throw new PyError('SyntaxError', 'invalid syntax — put a value after =')
    let v = p.expr()
    if (!p.atEnd()) throw new PyError('SyntaxError', 'invalid syntax')
    if (toks[1].v !== '=') {
      const cur = r.scope.vars.get(name)
      if (!cur) throw new PyError('NameError', `name '${name}' is not defined`)
      const op = toks[1].v[0]
      const q = new Parser([{ t: 'name', v: '__a' }, { t: 'op', v: op }, { t: 'name', v: '__b' }], { ...r.scope, vars: new Map([['__a', cur], ['__b', v]]) })
      v = q.expr()
    }
    r.scope.vars.set(name, v)
    return null
  }
  if (toks.length >= 2 && toks[0].t === 'name' && toks[1].t === 'op' && toks[1].v === '==' && toks.length === 2) throw new PyError('SyntaxError', 'invalid syntax')
  return evalExpr(t, r)
}

function runBody(lines: string[], r: Run) {
  for (const l of lines) {
    const m = HEADER.exec(l.trim())
    if (m) runClauses([clauseOf(l.trim())], r)
    else simple(l, r)
  }
}

function clauseOf(line: string): Clause & { inline: string } {
  const m = HEADER.exec(line)
  if (!m) throw new PyError('SyntaxError', 'expected \':\'')
  if (m[4]) return { kind: 'else', header: '', body: [], inline: m[5] }
  return { kind: m[1] as Clause['kind'], header: m[2].trim(), body: [], inline: m[3] }
}

function runClauses(clauses: (Clause & { inline?: string })[], r: Run) {
  const bodyOf = (c: Clause & { inline?: string }) => (c.inline ? [c.inline, ...c.body] : c.body)
  const first = clauses[0]
  if (first.kind === 'for') {
    const m = /^([A-Za-z_]\w*)\s+in\s+(.+)$/.exec(first.header)
    if (!m) throw new PyError('SyntaxError', 'a for loop looks like: for item in items:')
    const items = evalExpr(m[2], r)
    if (items.k !== 'list' && items.k !== 'str') throw new PyError('TypeError', `'${items.k === 'none' ? 'NoneType' : items.k}' object is not iterable`)
    const seq: PyVal[] = items.k === 'list' ? [...items.v] : [...items.v].map((c) => ({ k: 'str', v: c }) as PyVal)
    r.loopUsed = true
    for (const it of seq) {
      r.scope.vars.set(m[1], it)
      r.iterations++
      if (r.iterations > 1000) throw new PyError('ValueError', 'loop stopped after 1000 iterations in this practice prompt')
      runBody(bodyOf(first), r)
    }
    return
  }
  if (first.kind !== 'if') throw new PyError('SyntaxError', `“${first.kind}” needs an if before it`)
  r.ifUsed = true
  for (const c of clauses) {
    if (c.kind === 'else' || truthy(evalExpr(c.header, r))) {
      runBody(bodyOf(c), r)
      return
    }
  }
}

export function reducePython(s: PyState, a: PracticeAction): PyState {
  if (a.target === PY_T.vars) return done(s, a, {})
  if (a.target !== PY_T.input) return done(s, a, {}, false, 'That control isn’t part of this simulator.')
  if (a.type === 'set_text') return { ...s, term: { ...s.term, draft: (a.value ?? '').slice(0, 300) }, revision: s.revision + 1, lastAction: null }

  const raw = (a.value ?? s.term.draft).replace(/\s+$/, '')
  const prompt = promptOf(s)
  const vars = new Map(s.vars.map(([k, v]) => [k, deepCopy(v)]))
  const r: Run = { scope: { vars, print: (t) => r.printed.push(t) }, printed: [], ifUsed: false, loopUsed: false, iterations: 0 }
  const lines: TermLine[] = []
  let block = s.block
  let echo: PyVal | null = null
  let toRun: (Clause & { inline?: string })[] | null = null
  let error: PyError | null = null

  try {
    if (block) {
      if (!raw.trim()) {
        if (block.every((c) => !c.body.length && !(c as { inline?: string }).inline)) throw new PyError('SyntaxError', 'expected an indented block — indent the next line with spaces')
        toRun = block
        block = null
      } else if (/^\s+/.test(raw)) {
        block = block.map((c, i) => (i === block!.length - 1 ? { ...c, body: [...c.body, raw.trim()] } : c))
      } else if (/^(elif\b.*|else\s*):\s*$/.test(raw.trim()) && block[0].kind === 'if') {
        block = [...block, clauseOf(raw.trim())]
      } else {
        block = null
        throw new PyError('SyntaxError', 'expected an indented block — lines inside if/for start with spaces')
      }
    } else if (raw.trim()) {
      const line = raw.trim()
      const m = HEADER.exec(line)
      if (/^(if|elif|for|while|else)\b/.test(line) && !m) throw new PyError('SyntaxError', "expected ':' at the end of the line")
      if (m) {
        const c = clauseOf(line)
        if (c.kind === 'elif' || c.kind === 'else') throw new PyError('SyntaxError', `“${c.kind}” needs an if before it`)
        if (c.inline) toRun = [c]
        else block = [{ kind: c.kind, header: c.header, body: [] }]
      } else {
        echo = simple(line, r)
      }
    }
    if (toRun) runClauses(toRun, r)
  } catch (e) {
    if (!(e instanceof PyError)) throw e
    error = e
  }

  r.printed.forEach((p) => p.split('\n').forEach((t) => lines.push(out(t))))
  if (!error && echo && echo.k !== 'none') lines.push(out(repr(echo)))
  if (error) {
    lines.push(info('Traceback (most recent call last):'), info('  File "<stdin>", line 1, in <module>'), err(`${error.kind}: ${error.message}`))
    if (error.kind === 'TypeError' && /concatenate str/.test(error.message)) lines.push(info('hint: turn the number into text first with str(…)'))
  }
  const finishedLine = !block
  const ok = !error
  const printedText = r.printed.join('\n')
  return done(
    s,
    a,
    {
      term: appendRun(s.term, prompt, raw, lines),
      vars: error ? s.vars : [...vars.entries()],
      block: error ? null : block,
      lastCommand: raw.trim().replace(/\s+/g, ' ').slice(0, 80) || null,
      lastOk: ok,
      lastError: error ? error.kind : 'none',
      lastResult: !error && echo && echo.k !== 'none' ? repr(echo).slice(0, 80) : finishedLine ? null : s.lastResult,
      lastOutput: printedText ? printedText.slice(0, 80) : finishedLine ? null : s.lastOutput,
      printed: s.printed + r.printed.length,
      ifUsed: finishedLine ? r.ifUsed && ok : false,
      loopUsed: finishedLine ? r.loopUsed && ok : false,
      loopIterations: finishedLine ? r.iterations : 0,
    },
    ok,
    error ? `${error.kind}: ${error.message}` : undefined,
  )
}

export function pythonFields(s: PyState): FieldMap {
  const vars = new Map(s.vars)
  const n = (k: string) => {
    const v = vars.get(k)
    return v && (v.k === 'int' || v.k === 'float') ? v.v : null
  }
  const temps = vars.get('temps')
  const name = vars.get('name')
  return {
    lastCommand: s.lastCommand,
    lastCommandOk: s.lastOk,
    lastError: s.lastError,
    lastResult: s.lastResult,
    lastOutput: s.lastOutput,
    'printed.count': s.printed,
    'var.name': name ? (name.k === 'str' ? name.v.slice(0, 80) : repr(name).slice(0, 80)) : null,
    'var.age': n('age'),
    'var.temps.length': temps?.k === 'list' ? temps.v.length : 0,
    'var.temps.sum': temps?.k === 'list' && temps.v.every((x) => x.k === 'int' || x.k === 'float') ? temps.v.reduce((p, x) => p + (x as { v: number }).v, 0) : null,
    'var.temp': n('temp'),
    'if.used': s.ifUsed,
    'loop.used': s.loopUsed,
    'loop.iterations': s.loopIterations,
  }
}

