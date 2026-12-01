import type { PracticeSim } from '../practice/types'
import { CView } from './CView'
import { cFields, initC, reduceC, type CState } from './cModel'

export const cSim: PracticeSim<CState> = {
  id: 'c-sim',
  init: initC,
  reduce: reduceC,
  fields: cFields,
  View: CView,
  summarize: (lesson, s) => (s.lastRunOutput ? `Lesson complete — your program printed “${s.lastRunOutput}”.` : `Lesson complete — ${lesson.title}.`),
}
