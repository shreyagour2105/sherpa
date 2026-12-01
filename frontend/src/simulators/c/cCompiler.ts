/**
 * A tiny simulated C compiler for straight-line beginner programs.
 * It checks a few common mistakes the way gcc reports them, then "runs"
 * main() by interpreting declarations, assignments and printf calls.
 * Learner code is never executed by the browser.
 */

export interface Diagnostic {
  line: number
  col: number
  severity: 'error' | 'warning'
  message: string
}
export interface Build {
  diagnostics: Diagnostic[]
  output: string[] | null // program output if it compiled
}

type CVal = { t: 'int' | 'double'; v: number } | { t: 'str'; v: string }

class CErr extends Error {}

function unescape(s: string) {
  return s.replace(/\\(n|t|"|\\)/g, (_, c: string) => (c === 'n' ? '\n' : c === 't' ? '\t' : c))
}

/** Splits top-level comma-separated arguments of a call. */
function splitArgs(s: string): string[] {
  const out: string[] = []
  let depth = 0
  let q = false
  let cur = ''
  for (let i = 0; i < s.length; i++) {
    const ch = s[i]
    if (ch === '"' && s[i - 1] !== '\\') q = !q
    if (!q && ch === '(') depth++
    if (!q && ch === ')') depth--
    if (!q && depth === 0 && ch === ',') {
      out.push(cur.trim())
      cur = ''
    } else cur += ch
  }
  if (cur.trim()) out.push(cur.trim())
  return out
}

function evalExpr(src: string, vars: Map<string, CVal>): CVal {
  const toks = src.match(/\d+\.\d*|\.\d+|\d+|[A-Za-z_]\w*|"(?:[^"\\]|\\.)*"|[-+*/%()]/g) ?? []
  let i = 0
  const peek = () => toks[i]
  const arith = (op: string, a: CVal, b: CVal): CVal => {
    if (a.t === 'str' || b.t === 'str') throw new CErr('invalid operands to binary expression')
    const dbl = a.t === 'double' || b.t === 'double'
    let v: number
    if (op === '+') v = a.v + b.v
    else if (op === '-') v = a.v - b.v
    else if (op === '*') v = a.v * b.v
    else if (op === '%') v = a.v % b.v
    else {
      if (b.v === 0) throw new CErr('division by zero')
      v = dbl ? a.v / b.v : Math.trunc(a.v / b.v)
    }
    return { t: dbl ? 'double' : 'int', v }
  }
  const primary = (): CVal => {
    const t = toks[i++]
    if (t === undefined) throw new CErr('expected expression')
    if (t === '(') {
      if (peek() === 'double' || peek() === 'int' || peek() === 'float') {
        const ty = toks[i++]
        if (toks[i++] !== ')') throw new CErr("expected ')'")
        const v = unary()
        if (v.t === 'str') throw new CErr('cannot cast a string')
        return ty === 'int' ? { t: 'int', v: Math.trunc(v.v) } : { t: 'double', v: v.v }
      }
      const v = sum()
      if (toks[i++] !== ')') throw new CErr("expected ')'")
      return v
    }
    if (/^\d/.test(t) || t.startsWith('.')) return t.includes('.') ? { t: 'double', v: Number(t) } : { t: 'int', v: Number(t) }
    if (t.startsWith('"')) return { t: 'str', v: unescape(t.slice(1, -1)) }
    const v = vars.get(t)
    if (!v) throw new CErr(`'${t}' undeclared (first use in this function)`)
    return v
  }
  const unary = (): CVal => {
    if (peek() === '-') {
      i++
      const v = unary()
      if (v.t === 'str') throw new CErr('wrong type argument to unary minus')
      return { ...v, v: -v.v }
    }
    return primary()
  }
  const term = (): CVal => {
    let l = unary()
    while (peek() === '*' || peek() === '/' || peek() === '%') l = arith(toks[i++], l, unary())
    return l
  }
  const sum = (): CVal => {
    let l = term()
    while (peek() === '+' || peek() === '-') l = arith(toks[i++], l, term())
    return l
  }
  const v = sum()
  if (i < toks.length) throw new CErr(`expected ';' before '${toks[i]}'`)
  return v
}

function formatPrintf(fmt: string, args: CVal[], line: number, warn: (d: Diagnostic) => void): string {
  let k = 0
  return fmt.replace(/%(\.\d+)?([dfsci%])/g, (m, prec: string | undefined, conv: string) => {
    if (conv === '%') return '%'
    const a = args[k++]
    const n = k + 1
    if (!a) {
      warn({ line, col: 12, severity: 'warning', message: `format '${m}' expects a matching argument [-Wformat=]` })
      return ''
    }
    if ((conv === 'd' || conv === 'i') && a.t !== 'int') {
      warn({ line, col: 12, severity: 'warning', message: `format '%d' expects argument of type 'int', but argument ${n} has type '${a.t === 'str' ? 'char *' : 'double'}' [-Wformat=]` })
      return a.t === 'double' ? '0' : '0'
    }
    if (conv === 'f' && a.t !== 'double') {
      warn({ line, col: 12, severity: 'warning', message: `format '${m}' expects argument of type 'double', but argument ${n} has type '${a.t === 'str' ? 'char *' : 'int'}' [-Wformat=]` })
      return (0).toFixed(prec ? Number(prec.slice(1)) : 6)
    }
    if (conv === 's') return a.t === 'str' ? a.v : String(a.v)
    if (conv === 'c') return a.t === 'int' ? String.fromCharCode(a.v) : '?'
    if (conv === 'f') return (a.v as number).toFixed(prec ? Number(prec.slice(1)) : 6)
    return String(Math.trunc(a.v as number))
  })
}

export function compile(file: string, source: string): Build {
  const diags: Diagnostic[] = []
  const lines = source.split('\n')
  const at = (line: number, col: number, severity: Diagnostic['severity'], message: string) => diags.push({ line, col, severity, message })

  if (!/#include\s*<stdio\.h>/.test(source) && /printf/.test(source)) at(1, 1, 'warning', "implicit declaration of function 'printf' — add #include <stdio.h>")
  const mainLine = lines.findIndex((l) => /\bint\s+main\s*\(/.test(l))
  if (mainLine < 0) {
    at(1, 1, 'error', "undefined reference to 'main' — every C program needs an int main(void) function")
    return { diagnostics: diags, output: null }
  }
  const quotes = (source.match(/(?<!\\)"/g) ?? []).length
  if (quotes % 2) {
    const ln = lines.findIndex((l) => ((l.match(/(?<!\\)"/g) ?? []).length % 2) === 1)
    at(ln + 1, lines[ln].indexOf('"') + 1, 'error', 'missing terminating " character')
    return { diagnostics: diags, output: null }
  }
  const opens = (source.match(/\{/g) ?? []).length
  const closes = (source.match(/\}/g) ?? []).length
  if (opens !== closes) {
    at(lines.length, 1, 'error', opens > closes ? "expected '}' at end of input" : "expected identifier or '(' before '}' token")
    return { diagnostics: diags, output: null }
  }

  // Statements inside main: each line must end in ; { or }.
  const body: { text: string; line: number }[] = []
  let depth = 0
  for (let i = 0; i < lines.length; i++) {
    const raw = lines[i].replace(/\/\/.*$/, '')
    const t = raw.trim()
    const before = depth
    depth += (t.match(/\{/g) ?? []).length - (t.match(/\}/g) ?? []).length
    if (i <= mainLine || before < 1 || !t || t === '}' || t === '{' || t.startsWith('#') || t.startsWith('/*') || t.startsWith('*')) continue
    if (!/[;{}]$/.test(t)) {
      // gcc points at the next token: the start of the next non-empty line.
      let j = i + 1
      while (j < lines.length && !lines[j].trim()) j++
      const next = lines[j]?.trim().split(/[\s(;]/)[0] ?? '}'
      at(i + 1, raw.length + 1, 'error', `expected ';' before '${next || '}'}'`)
      continue
    }
    body.push({ text: t.replace(/;$/, ''), line: i + 1 })
  }
  if (diags.some((d) => d.severity === 'error')) return { diagnostics: diags, output: null }

  const vars = new Map<string, CVal>()
  const output: string[] = []
  let buf = ''
  try {
    for (const { text, line } of body) {
      if (/^return\b/.test(text)) break
      const decl = /^(int|double|float)\s+([A-Za-z_]\w*)\s*=\s*(.+)$/.exec(text)
      const assign = /^([A-Za-z_]\w*)\s*=\s*(.+)$/.exec(text)
      const call = /^([A-Za-z_]\w*)\s*\((.*)\)$/.exec(text)
      if (decl) {
        const v = evalExpr(decl[3], vars)
        if (v.t === 'str') throw new CErr(`initialising '${decl[1]}' from a string`)
        const t = decl[1] === 'int' ? 'int' : 'double'
        vars.set(decl[2], { t, v: t === 'int' ? Math.trunc(v.v) : v.v })
      } else if (assign && !text.includes('==')) {
        const cur = vars.get(assign[1])
        if (!cur) throw new CErr(`'${assign[1]}' undeclared (first use in this function)`)
        const v = evalExpr(assign[2], vars)
        if (v.t === 'str' || cur.t === 'str') throw new CErr('incompatible types in assignment')
        vars.set(assign[1], { t: cur.t, v: cur.t === 'int' ? Math.trunc(v.v) : v.v })
      } else if (call) {
        if (call[1] !== 'printf' && call[1] !== 'puts') {
          at(line, 5, 'error', `implicit declaration of function '${call[1]}'${call[1] === 'prinf' || call[1] === 'print' ? "; did you mean 'printf'?" : ''}`)
          return { diagnostics: diags, output: null }
        }
        const args = splitArgs(call[2]).map((a) => evalExpr(a, vars))
        const fmt = args[0]
        if (!fmt || fmt.t !== 'str') throw new CErr(`${call[1]} needs a string in double quotes first`)
        buf += call[1] === 'puts' ? fmt.v + '\n' : formatPrintf(fmt.v, args.slice(1), line, (d) => diags.push(d))
      } else if (/^(int|double|float)\s+[A-Za-z_]\w*$/.test(text)) {
        const [ty, name] = text.split(/\s+/)
        vars.set(name, { t: ty === 'int' ? 'int' : 'double', v: 0 })
      } else {
        throw new CErr(`this practice compiler doesn’t understand “${text.slice(0, 40)}”`)
      }
    }
  } catch (e) {
    if (!(e instanceof CErr)) throw e
    const line = body.find((b) => b.text && e.message.includes(b.text.split(/\s/)[0]))?.line ?? mainLine + 2
    at(line, 5, 'error', e.message)
    return { diagnostics: diags, output: null }
  }
  output.push(...buf.replace(/\n$/, '').split('\n'))
  void file
  return { diagnostics: diags, output: buf ? output : [] }
}

/** gcc-style text for a diagnostic. */
export const diagText = (file: string, d: Diagnostic) => `${file}:${d.line}:${d.col}: ${d.severity}: ${d.message}`

/** Static facts about the source the lessons check. */
export function analyse(source: string) {
  const compact = source.replace(/\s+/g, ' ')
  const avg = /\b(int|double|float)\s+average\b/.exec(source)
  const msg = /printf\s*\(\s*"((?:[^"\\]|\\.)*)"/.exec(source)
  return {
    averageType: avg ? (avg[1] === 'int' ? 'int' : 'double') : 'none',
    usesCast: /\(\s*(double|float)\s*\)\s*total\b/.test(compact) || /\btotal\s*\/\s*\(\s*(double|float)\s*\)/.test(compact) || /\(\s*(double|float)\s*\)\s*count\b/.test(compact),
    formatFloat: /%\.2f/.test(source),
    message: msg ? unescape(msg[1]).replace(/\n$/, '').slice(0, 80) : null,
  }
}
