import { C_T, type FieldMap, type PracticeAction } from '@sherpa/shared'
import { appendRun, err, info, newTerm, out, splitWords, type TermLine, type TermState } from '../practice/terminal'
import { done, type PracticeBase } from '../practice/types'
import { analyse, compile, diagText } from './cCompiler'

export interface Binary {
  name: string
  source: string
  output: string[]
}

export interface CState extends PracticeBase {
  file: string
  source: string
  original: string
  term: TermState
  binary: Binary | null
  buildStatus: 'none' | 'ok' | 'warning' | 'error'
  buildErrors: number
  buildWarnings: number
  runs: number
  lastRunOutput: string | null
  lastRunSource: string | null
  lastCommand: string | null
  lastOk: boolean
}

export const PROMPT = 'learner@sherpa:~/c$ '

const HELLO = `#include <stdio.h>

int main(void) {
    printf("Hello, Sherpa!\\n");
    return 0;
}
`
const BROKEN = `#include <stdio.h>

int main(void) {
    int year = 2026;
    printf("Hello from %d!\\n", year)
    return 0;
}
`
const AVERAGE = `#include <stdio.h>

int main(void) {
    int total = 7;
    int count = 2;
    int average = total / count;
    printf("Average: %d\\n", average);
    return 0;
}
`

export function initC(lessonId: string): CState {
  const [file, source] = lessonId === 'c-fix-errors' ? ['hello.c', BROKEN] : lessonId === 'c-types' ? ['average.c', AVERAGE] : ['hello.c', HELLO]
  return {
    revision: 0,
    lastAction: null,
    file,
    source,
    original: source,
    term: newTerm(['Practice terminal · a simulated gcc, nothing is compiled or run on your computer.', 'Edit the file above, then build and run it here. Type help for the commands.']),
    binary: null,
    buildStatus: 'none',
    buildErrors: 0,
    buildWarnings: 0,
    runs: 0,
    lastRunOutput: null,
    lastRunSource: null,
    lastCommand: null,
    lastOk: true,
  }
}

/** `ok` is whether the command succeeded; a failed build is still a successful use of gcc, so it can complete a step. */
type R = { patch: Partial<CState>; lines: TermLine[]; ok?: boolean; error?: string; clear?: boolean; actionOk?: boolean }

function run(s: CState, line: string): R {
  const words = splitWords(line) ?? []
  const [cmd, ...args] = words
  if (!cmd) return { patch: {}, lines: [] }
  if (cmd === 'clear') return { patch: {}, lines: [], clear: true }
  if (cmd === 'help')
    return {
      patch: {},
      lines: [`Commands: ls · cat ${s.file} · gcc ${s.file} -o ${s.file.replace(/\.c$/, '')} · ./${s.file.replace(/\.c$/, '')} · clear`].map(out),
    }
  if (cmd === 'ls') return { patch: {}, lines: [out([s.file, s.binary?.name].filter(Boolean).join('  '))] }
  if (cmd === 'cat') {
    if (args[0] !== s.file) return { patch: {}, lines: [err(`cat: ${args[0] ?? ''}: No such file or directory`)], ok: false, error: `The file is called ${s.file}.` }
    return { patch: {}, lines: s.source.replace(/\n$/, '').split('\n').map(out) }
  }
  if (cmd === 'gcc' || cmd === 'cc') {
    const src = args.find((a) => a.endsWith('.c'))
    const oIdx = args.indexOf('-o')
    const name = oIdx >= 0 ? args[oIdx + 1] : 'a.out'
    if (!src) return { patch: {}, lines: [err('gcc: fatal error: no input files'), info('compilation terminated.')], ok: false, error: `Tell gcc which file to compile: gcc ${s.file} -o ${s.file.replace(/\.c$/, '')}` }
    if (src !== s.file) return { patch: {}, lines: [err(`gcc: error: ${src}: No such file or directory`)], ok: false, error: `The file is called ${s.file}.` }
    if (!name || name.endsWith('.c')) return { patch: {}, lines: [err('gcc: error: -o needs a program name that isn’t a .c file')], ok: false, error: `After -o, give the program a name, like ${s.file.replace(/\.c$/, '')}.` }
    const b = compile(s.file, s.source)
    const errors = b.diagnostics.filter((d) => d.severity === 'error').length
    const warnings = b.diagnostics.length - errors
    const lines: TermLine[] = []
    for (const d of b.diagnostics) {
      lines.push(d.severity === 'error' ? err(diagText(s.file, d)) : info(diagText(s.file, d)))
      const src = s.source.split('\n')[d.line - 1]
      if (src !== undefined) {
        lines.push(out(`    ${d.line} | ${src}`))
        lines.push(out(`      | ${' '.repeat(Math.max(0, d.col - 1))}^`))
      }
    }
    const status = errors ? 'error' : warnings ? 'warning' : 'ok'
    return {
      patch: {
        buildStatus: status,
        buildErrors: errors,
        buildWarnings: warnings,
        binary: b.output ? { name, source: s.source, output: b.output } : s.binary,
      },
      lines,
      ok: !errors,
      actionOk: true,
      error: errors ? `The build failed: read the first error line — ${b.diagnostics.find((d) => d.severity === 'error')!.message} (line ${b.diagnostics.find((d) => d.severity === 'error')!.line}).` : undefined,
    }
  }
  if (cmd.startsWith('./')) {
    const name = cmd.slice(2)
    if (!s.binary || s.binary.name !== name) {
      return {
        patch: {},
        lines: [err(`bash: ${cmd}: No such file or directory`)],
        ok: false,
        error: s.binary ? `The program is called ${s.binary.name}: run ./${s.binary.name}` : 'There’s no program yet — compile it with gcc first.',
      }
    }
    return {
      patch: { runs: s.runs + 1, lastRunOutput: s.binary.output.join(' / ').slice(0, 80) || '', lastRunSource: s.binary.source },
      lines: s.binary.output.map(out),
    }
  }
  if (cmd === s.file.replace(/\.c$/, '') || cmd === 'a.out') {
    return { patch: {}, lines: [err(`${cmd}: command not found`)], ok: false, error: `To run a program in the current folder, put ./ in front: ./${cmd}` }
  }
  return { patch: {}, lines: [err(`${cmd}: command not found`)], ok: false, error: `${cmd} isn’t available here. Type help to see the commands.` }
}

export function reduceC(s: CState, a: PracticeAction): CState {
  if (a.target === C_T.editor) {
    if (a.type !== 'set_text') return done(s, a, {})
    return done(s, a, { source: (a.value ?? '').slice(0, 5000) })
  }
  if (a.target !== C_T.input) return done(s, a, {}, false, 'That control isn’t part of this simulator.')
  if (a.type === 'set_text') return { ...s, term: { ...s.term, draft: (a.value ?? '').slice(0, 300) }, revision: s.revision + 1, lastAction: null }
  const line = (a.value ?? s.term.draft).trim()
  const r = run(s, line)
  const ok = r.ok ?? true
  const actionOk = r.actionOk ?? ok
  return done(
    s,
    a,
    { ...r.patch, term: appendRun(s.term, PROMPT, line, r.lines, r.clear), lastCommand: line.replace(/\s+/g, ' ').slice(0, 80) || null, lastOk: ok },
    actionOk,
    actionOk ? undefined : r.error,
  )
}

export function cFields(s: CState): FieldMap {
  const facts = analyse(s.source)
  const missingSemicolon = compile(s.file, s.source).diagnostics.some((d) => d.message.startsWith("expected ';'"))
  return {
    lastCommand: s.lastCommand,
    lastCommandOk: s.lastOk,
    'build.status': s.buildStatus,
    'build.errors': s.buildErrors,
    'build.warnings': s.buildWarnings,
    'build.upToDate': s.binary !== null && s.binary.source === s.source,
    'binary.exists': s.binary !== null,
    'run.count': s.runs,
    'run.output': s.lastRunOutput,
    'run.upToDate': s.lastRunSource !== null && s.lastRunSource === s.source,
    'source.edited': s.source !== s.original,
    'source.missingSemicolon': missingSemicolon,
    'source.averageType': facts.averageType,
    'source.usesCast': facts.usesCast,
    'source.formatFloat': facts.formatFloat,
    'source.message': facts.message,
  }
}
