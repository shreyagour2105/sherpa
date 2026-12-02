import { describe, expect, it } from 'vitest'
import { BoolSyntaxError, equivalent, evaluate, format, minterms, parseBoolean, truthTable, variablesOf, working } from './boolean'
import { DESIGN_TARGETS, FULL_ADDER, checkCircuit, rippleAdd, simulate } from './circuits'

const table = (src: string) => truthTable(parseBoolean(src)).map((r) => r.output).join('')

describe('Boolean parser', () => {
  it('reads every common notation the same way', () => {
    for (const src of ['A·B + C’', 'A*B | !C', 'A&B+~C', 'A AND B OR NOT C', "AB + C'", 'ab + c\'']) {
      expect(table(src)).toBe('10101011')
    }
  })
  it('follows NOT > AND > XOR > OR precedence and parentheses', () => {
    expect(table('A + B·C')).toBe('00011111')
    expect(table('(A + B)·C')).toBe('00010101')
    expect(table('A ^ B')).toBe('0110')
    expect(table('A NAND B')).toBe('1110')
    expect(table('A NOR B')).toBe('1000')
    expect(table("(A+B)'")).toBe('1000')
    expect(table('!(A&B)')).toBe(table('A NAND B'))
  })
  it('evaluates with given inputs and lists variables and minterms', () => {
    const e = parseBoolean("A'B + AB'")
    expect(variablesOf(e)).toEqual(['A', 'B'])
    expect(evaluate(e, { A: 1, B: 0 })).toBe(1)
    expect(minterms(truthTable(e))).toEqual([1, 2])
    expect(format(parseBoolean('a and (b or c)'))).toBe('A·(B + C)')
  })
  it('shows working innermost first', () => {
    const steps = working(parseBoolean('A·B + C'), { A: 1, B: 1, C: 0 })
    expect(steps.map((s) => `${s.text}=${s.value}`)).toEqual(['A·B=1', 'A·B + C=1'])
  })
  it('checks equivalence (De Morgan)', () => {
    expect(equivalent(parseBoolean("(A·B)'"), parseBoolean("A' + B'"))).toBe(true)
    expect(equivalent(parseBoolean("(A·B)'"), parseBoolean("A'·B'"))).toBe(false)
  })
  it('explains mistakes with a position', () => {
    for (const bad of ['A +', '(A + B', 'A + B)', 'X + A', 'A $ B', '', 'HELLO']) {
      expect(() => parseBoolean(bad)).toThrow(BoolSyntaxError)
    }
    expect(() => parseBoolean('A'.repeat(200))).toThrow(/under/)
  })
})

describe('gate-slot circuits', () => {
  it('each design target has exactly the documented answer', () => {
    const answers = [
      { g1: 'OR', g2: 'AND' },
      { g1: 'AND', g2: 'OR' },
      { g1: 'XOR', g2: 'AND' },
      { g1: 'NOR', g2: 'OR' },
    ] as const
    DESIGN_TARGETS.forEach((t, i) => {
      expect(checkCircuit(t, answers[i]!).correct).toBe(true)
      expect(checkCircuit(t, { g1: 'AND', g2: 'AND' }).correct).toBe(i === -1)
    })
  })
  it('reports incomplete circuits and wrong rows', () => {
    const t = DESIGN_TARGETS[0]!
    expect(checkCircuit(t, { g1: 'OR' })).toMatchObject({ complete: false, correct: false })
    expect(simulate(t, { g1: 'OR' }).Y!.every((v) => v === null)).toBe(true)
    expect(checkCircuit(t, { g1: 'AND', g2: 'AND' }).wrongRows).toEqual([3, 5])
  })
  it('full adder is correct only with XOR, XOR, AND, AND, OR', () => {
    expect(checkCircuit(FULL_ADDER, { x1: 'XOR', s: 'XOR', a1: 'AND', a2: 'AND', cout: 'OR' }).correct).toBe(true)
    expect(checkCircuit(FULL_ADDER, { x1: 'XOR', s: 'XOR', a1: 'AND', a2: 'AND', cout: 'XOR' }).correct).toBe(true) // carries never both 1
    expect(checkCircuit(FULL_ADDER, { x1: 'OR', s: 'XOR', a1: 'AND', a2: 'AND', cout: 'OR' }).correct).toBe(false)
  })
  it('ripple-adds binary numbers', () => {
    expect(rippleAdd('01', '11').sum).toBe('100')
    expect(rippleAdd('101', '011').sum).toBe('1000')
    expect(rippleAdd('10', '01').sum).toBe('11')
  })
})
