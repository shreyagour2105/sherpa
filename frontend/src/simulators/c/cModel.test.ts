import { describe, expect, it } from 'vitest'
import { cFields, initC, reduceC, type CState } from './cModel'

const sh = (s: CState, line: string) => reduceC(s, { type: 'run', target: 'c.term.input', value: line })
const edit = (s: CState, f: (src: string) => string) => reduceC(s, { type: 'set_text', target: 'c.editor', value: f(s.source) })
const text = (s: CState) => s.term.lines.map((l) => l.text).join('\n')

describe('practice C compiler', () => {
  it('builds and runs hello world, and the old binary stays old after an edit', () => {
    let s = sh(initC('c-compile-run'), 'gcc hello.c -o hello')
    expect(cFields(s)['build.status']).toBe('ok')
    s = sh(s, './hello')
    expect(cFields(s)['run.output']).toBe('Hello, Sherpa!')
    s = edit(s, (src) => src.replace('Hello, Sherpa!', 'Hi, I wrote C'))
    s = sh(s, './hello')
    expect(cFields(s)['run.output']).toBe('Hello, Sherpa!')
    expect(cFields(s)['run.upToDate']).toBe(false)
    s = sh(s, 'gcc hello.c -o hello')
    s = sh(s, './hello')
    expect(cFields(s)['run.output']).toBe('Hi, I wrote C')
    expect(cFields(s)['run.upToDate']).toBe(true)
  })

  it('reports a missing semicolon like gcc', () => {
    let s = sh(initC('c-fix-errors'), 'gcc hello.c -o hello')
    expect(text(s)).toContain("hello.c:5:37: error: expected ';' before 'return'")
    expect(cFields(s)['source.missingSemicolon']).toBe(true)
    s = edit(s, (src) => src.replace('year)\n', 'year);\n'))
    s = sh(s, 'gcc hello.c -o hello')
    s = sh(s, './hello')
    expect(cFields(s)['run.output']).toBe('Hello from 2026!')
  })

  it('shows integer division, the format warning and the cast fix', () => {
    let s = sh(initC('c-types'), 'gcc average.c -o average')
    s = sh(s, './average')
    expect(cFields(s)['run.output']).toBe('Average: 3')
    s = edit(s, (src) => src.replace('int average', 'double average'))
    s = sh(s, 'gcc average.c -o average')
    expect(cFields(s)['build.status']).toBe('warning')
    s = edit(s, (src) => src.replace('%d', '%.2f'))
    s = sh(s, 'gcc average.c -o average')
    s = sh(s, './average')
    expect(cFields(s)['run.output']).toBe('Average: 3.00')
    s = edit(s, (src) => src.replace('total / count', '(double) total / count'))
    expect(cFields(s)['source.usesCast']).toBe(true)
    s = sh(s, 'gcc average.c -o average')
    s = sh(s, './average')
    expect(cFields(s)['run.output']).toBe('Average: 3.50')
  })
})
