import { CAD_TARGET_IDS as T, type CadAction, type CadState } from '@sherpa/shared'
import { describe, expect, it } from 'vitest'
import { checkMyWork, createAssessment, dispatchAssessmentAction } from '../../engine/assessmentEngine'
import { cadAdapter } from '../../simulators/cad/cadAdapter'
import { ASSESSMENTS } from './assessments'

type A = CadAction
const plate = (w: number, h: number, depth: number): A[] => [
  { type: 'select_tool', target: T.toolbarSketch, tool: 'sketch' },
  { type: 'select_plane', target: T.treePlaneTop, plane: 'top' },
  { type: 'select_tool', target: T.toolbarRectangle, tool: 'rectangle' },
  { type: 'draw_rectangle', target: T.viewport, x1: 0, y1: 0, x2: w, y2: h },
  { type: 'finish_sketch', target: T.toolbarFinishSketch },
  { type: 'select_tool', target: T.toolbarExtrude, tool: 'extrude' },
  { type: 'select_profile', target: T.propsExtrudeProfile },
  { type: 'set_extrude_depth', target: T.propsDepth, value: depth },
  { type: 'confirm_extrude', target: T.propsExtrudeConfirm },
]
const hole = (x: number, y: number, diameter: number, through: boolean, depth = 0): A[] => [
  { type: 'select_tool', target: T.toolbarHole, tool: 'hole' },
  { type: 'set_hole', target: T.propsHoleX, field: 'x', value: x },
  { type: 'set_hole', target: T.propsHoleY, field: 'y', value: y },
  { type: 'set_hole', target: T.propsHoleDiameter, field: 'diameter', value: diameter },
  ...(through ? [] : ([{ type: 'set_hole_through', target: T.propsHoleThrough, through: false }, { type: 'set_hole', target: T.propsHoleDepth, field: 'depth', value: depth }] as A[])),
  { type: 'confirm_hole', target: T.propsHoleConfirm },
]

function run(id: string, actions: A[]) {
  const spec = ASSESSMENTS[id]!
  let st = createAssessment(id, cadAdapter)
  for (const a of actions) st = dispatchAssessmentAction(st, cadAdapter, spec.requirements, a)
  return { st, spec, checked: checkMyWork(st, cadAdapter, spec.requirements, `lab-${id}`) }
}
const failing = (r: ReturnType<typeof run>) => r.checked.results!.filter((x) => !x.passed).map((x) => x.id)

describe('CAD projects are completable and validated against the real model', () => {
  it('name tag passes when built to spec', () => {
    const r = run('cad-name-tag', [...plate(70, 25, 4), ...hole(6, 12.5, 5, true), ...hole(40, 12.5, 14, false, 1.5)])
    expect(failing(r)).toEqual([])
    expect(r.checked.status).toBe('completed')
    expect((r.st.simState as CadState).features.filter((f) => f.type === 'hole')).toHaveLength(2)
  })

  it('name tag accepts the holes made in either order', () => {
    const r = run('cad-name-tag', [...plate(70, 25, 4), ...hole(40, 12.5, 14, false, 1.5), ...hole(6, 12.5, 5, true)])
    expect(failing(r)).toEqual([])
  })

  it('name tag fails on a wrong hole, and says which requirement is unmet', () => {
    const r = run('cad-name-tag', [...plate(70, 25, 4), ...hole(8, 12.5, 5, true), ...hole(40, 12.5, 14, false, 1.5)])
    expect(failing(r)).toEqual(['keyring'])
    expect(r.checked.status).toBe('in_progress')
  })

  it('name tag fails with no holes at all (nothing is faked)', () => {
    const r = run('cad-name-tag', plate(70, 25, 4))
    expect(failing(r)).toEqual(['keyring', 'recess', 'count'])
  })

  it('independent challenge passes with four corner holes and a central pocket', () => {
    const r = run('cad-independent-challenge', [
      ...plate(100, 60, 8),
      ...hole(10, 10, 6, true), ...hole(90, 10, 6, true), ...hole(10, 50, 6, true), ...hole(90, 50, 6, true),
      ...hole(50, 30, 20, false, 4),
    ])
    expect(failing(r)).toEqual([])
    expect(r.checked.status).toBe('completed')
  })

  it('independent challenge fails when the pocket is a through hole', () => {
    const r = run('cad-independent-challenge', [...plate(100, 60, 8), ...hole(10, 10, 6, true), ...hole(90, 10, 6, true), ...hole(10, 50, 6, true), ...hole(90, 50, 6, true), ...hole(50, 30, 20, true)])
    expect(failing(r)).toEqual(['pocket'])
  })

  it('undo removes a hole from the requirement check and redo restores it', () => {
    const base = [...plate(70, 25, 4), ...hole(6, 12.5, 5, true), ...hole(40, 12.5, 14, false, 1.5)]
    const undone = run('cad-name-tag', [...base, { type: 'undo', target: T.toolbarUndo }])
    expect(failing(undone)).toContain('recess')
    const redone = run('cad-name-tag', [...base, { type: 'undo', target: T.toolbarUndo }, { type: 'redo', target: T.toolbarRedo }])
    expect(failing(redone)).toEqual([])
  })
})

describe('hole rules', () => {
  const part = plate(70, 25, 4)
  const last = (actions: A[]) => (run('cad-name-tag', actions).st.simState as CadState).lastAction!
  it('rejects a hole that breaks through the edge', () => expect(last([...part, ...hole(2, 12.5, 5, true)]).ok).toBe(false))
  it('rejects a blind hole as deep as the plate', () => expect(last([...part, ...hole(35, 12.5, 5, false, 4)]).message).toMatch(/shallower/))
  it('rejects overlapping holes', () => expect(last([...part, ...hole(20, 12.5, 6, true), ...hole(24, 12.5, 6, true)]).message).toMatch(/Too close/))
  it('will not cut a hole before there is a solid', () => expect(last([{ type: 'select_tool', target: T.toolbarHole, tool: 'hole' }]).ok).toBe(false))
})
