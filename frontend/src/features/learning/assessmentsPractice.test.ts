import type { PracticeAction } from '@sherpa/shared'
import { describe, expect, it } from 'vitest'
import { LAB_EXTENSIONS, PRACTICE_SOLUTIONS } from '../../../../tests/practiceSolutions'
import { checkMyWork, createAssessment, dispatchAssessmentAction } from '../../engine/assessmentEngine'
import { adapterForTool } from '../workspace/simulatorAdapters'
import { courseContents } from './courseContents'
import { COURSES } from '../catalogue/courses'
import { ASSESSMENT_ACTIVITIES } from '@sherpa/shared'
import { ASSESSMENTS } from './assessments'
import { PRACTICE_ASSESSMENTS, PRACTICE_CAPSTONES } from './assessmentsPractice'

const specs = Object.values(PRACTICE_ASSESSMENTS)
const solve = (id: string, partial = false, extend = true) => {
  const spec = PRACTICE_ASSESSMENTS[id]!
  const adapter = adapterForTool(spec.tool, spec.scenario)
  let st = createAssessment(id, adapter)
  const steps = partial ? PRACTICE_SOLUTIONS[spec.scenario!]!.slice(0, 1) : [...PRACTICE_SOLUTIONS[spec.scenario!]!, ...(extend ? LAB_EXTENSIONS[id] ?? [] : [])]
  for (const step of steps)
    for (const a of step) {
      if (a.type === 'run') {
        st = dispatchAssessmentAction(st, adapter, spec.requirements, { type: 'set_text', target: a.target, value: a.value } as PracticeAction)
        st = dispatchAssessmentAction(st, adapter, spec.requirements, { type: 'run', target: a.target, value: a.value } as PracticeAction)
      } else st = dispatchAssessmentAction(st, adapter, spec.requirements, { type: a.type, target: a.target, value: a.value } as PracticeAction)
    }
  return checkMyWork(st, adapter, spec.requirements, `lab-${id}`)
}

describe('practice-course challenge labs and final projects', () => {
  it('the server-side assessment list matches the activities the app defines', () => {
    expect(Object.fromEntries(Object.values(ASSESSMENTS).map((a) => [a.id, a.kind]))).toEqual(ASSESSMENT_ACTIVITIES)
  })
  it('defines a lab and a project for each of the eight courses', () => {
    expect(Object.keys(PRACTICE_CAPSTONES)).toHaveLength(8)
    expect(specs.map((s) => s.kind).sort()).toEqual([...Array(8).fill('lab'), ...Array(8).fill('project')])
  })
  for (const spec of specs) {
    it(`${spec.id}: untouched work fails, real work passes`, () => {
      const untouched = checkMyWork(createAssessment(spec.id, adapterForTool(spec.tool, spec.scenario)), adapterForTool(spec.tool, spec.scenario), spec.requirements, `lab-${spec.id}`)
      expect(untouched.status).not.toBe('completed')
      expect(untouched.results!.some((r) => !r.passed)).toBe(true)
      const half = solve(spec.id, true)
      if (PRACTICE_SOLUTIONS[spec.scenario!]!.length > 1) expect(half.status).not.toBe('completed')
      const done = solve(spec.id)
      expect(done.results!.filter((r) => !r.passed).map((r) => r.id)).toEqual([])
      expect(done.status).toBe('completed')
    })
    it(`${spec.id}: is not completed by replaying its lesson alone`, () => {
      expect(LAB_EXTENSIONS[spec.id], 'extension defined').toBeDefined()
      const lessonOnly = solve(spec.id, false, false)
      expect(lessonOnly.status).not.toBe('completed')
      expect(lessonOnly.results!.some((r) => !r.passed)).toBe(true)
    })
    it(`${spec.id}: states outcomes, not operations`, () => {
      const text = [spec.brief, ...spec.deliverables, ...spec.objectives].join(' ')
      expect(text).not.toMatch(/\b(click|press|select the|choose the|type the command|next step|first,|then click)\b/i)
    })
  }
  it('every course lists its lab and project in the overview, locked behind the lessons', () => {
    for (const [courseId, ids] of Object.entries(PRACTICE_CAPSTONES)) {
      const course = COURSES.find((c) => c.id === courseId)!
      const items = courseContents(course).flatMap((m) => m.items)
      for (const id of ids) {
        const item = items.find((i) => i.id === `lab-${id}`)
        expect(item, id).toBeDefined()
        expect(item!.href).toBe(`/lab/${id}`)
      }
    }
  })
})
