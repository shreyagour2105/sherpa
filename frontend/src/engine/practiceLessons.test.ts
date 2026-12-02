import { PRACTICE_CAPABILITIES, type PracticeAction } from '@sherpa/shared'
import { describe, expect, it } from 'vitest'
import { PRACTICE_SOLUTIONS } from '../../../tests/practiceSolutions'
import { courseForLesson } from '../features/catalogue/courses'
import { findLesson } from '../features/lessons/lessonRegistry'
import { PRACTICE_SIMS } from '../simulators/practice/registry'
import type { PracticeBase } from '../simulators/practice/types'
import { createLessonEngine, dispatchLessonAction } from './lessonEngine'
import type { SimulatorAdapter } from './simulatorAdapter'

// Git, Octave, GitHub, CAD and Digital Electronics run on their dedicated engines; these are the practice-simulator courses.
const PRACTICE_TOOLS = new Set(['linux-sim', 'python-sim', 'c-sim', 'arduino-sim', 'kicad-sim', 'web-sim', 'security-sim', 'blender-sim'])

describe('every practice lesson can be finished by a learner', () => {
  const entries = Object.entries(PRACTICE_SOLUTIONS).filter(([id]) => {
    const f = findLesson(id)
    return f.kind === 'reviewed' && PRACTICE_TOOLS.has(f.lesson.tool)
  })
  it('covers all 24 practice lessons', () => expect(entries.length).toBe(24))
  for (const [lessonId, solution] of entries) {
    it(lessonId, () => {
      const found = findLesson(lessonId)
      expect(found.kind, `${lessonId} must pass parseAndCheckLesson`).toBe('reviewed')
      if (found.kind !== 'reviewed') return
      const lesson = found.lesson
      expect(courseForLesson(lessonId), 'listed in a course').toBeDefined()
      const sim = PRACTICE_SIMS[lesson.tool as keyof typeof PRACTICE_SIMS]
      expect(sim, `simulator for ${lesson.tool}`).toBeDefined()
      if (!sim) return
      const adapter: SimulatorAdapter<PracticeBase, PracticeAction> = {
        id: sim.id,
        capabilities: PRACTICE_CAPABILITIES[sim.id],
        createInitialState: () => sim.init(lessonId),
        applyAction: sim.reduce,
        getFields: sim.fields,
        getLastAction: (s) => s.lastAction,
      }
      expect(solution.length).toBe(lesson.steps.length)
      let engine = createLessonEngine(lesson, adapter)
      const caps = PRACTICE_CAPABILITIES[sim.id]
      // Whatever Ecto points at must be clickable in this step, even after the learner
      // wanders: switches tabs, opens menus or selects something else (all neutral).
      const checkGuide = (state: PracticeBase, i: number, why: string) => {
        const step = lesson.steps[i]
        const g = sim.guide?.(step, state)
        if (!g) return
        const ok = caps.neutralTargets.includes(g.target) || g.target === step.target || (step.allowedTargets ?? []).includes(g.target)
        expect(ok, `${lessonId} step ${i + 1} (${step.id}) ${why}: Ecto points at ${g.target}, which this step would refuse`).toBe(true)
      }
      solution.forEach((actions, i) => {
        expect(engine.stepIndex, `${lessonId}: before step ${i + 1}`).toBe(i)
        checkGuide(engine.simState, i, 'at the start')
        for (const n of caps.neutralTargets) {
          const wandered = sim.reduce(engine.simState, { type: 'click', target: n })
          checkGuide(wandered, i, `after clicking ${n}`)
        }
        for (const a of actions) {
          if (a.type === 'run') {
            engine = dispatchLessonAction(engine, adapter, { type: 'set_text', target: a.target, value: a.value })
            engine = dispatchLessonAction(engine, adapter, { type: 'run', target: a.target, value: a.value })
          } else {
            engine = dispatchLessonAction(engine, adapter, { type: a.type, target: a.target, value: a.value })
          }
          expect(engine.mistakeFeedback, `${lessonId} step ${i + 1} (${lesson.steps[i].id}) ${JSON.stringify(a)}`).toBeNull()
          if (engine.stepIndex === i && engine.status === 'in_progress') checkGuide(engine.simState, i, `after ${a.type} ${a.target}`)
        }
        const advanced = i === lesson.steps.length - 1 ? engine.status === 'completed' : engine.stepIndex === i + 1
        expect(advanced, `${lessonId}: step ${i + 1} "${lesson.steps[i].id}" should complete; fields ${JSON.stringify(adapter.getFields(engine.simState))}`).toBe(true)
      })
      // Step snapshots must restart cleanly.
      expect(Object.keys(engine.stepSnapshots).length).toBe(lesson.steps.length)
    })
  }
})
