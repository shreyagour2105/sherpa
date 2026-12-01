import type { PracticeSim } from '../practice/types'
import { BlenderView } from './BlenderView'
import { blenderFields, blenderGuide, initBlender, reduceBlender, type BlState } from './blenderModel'

export const blenderSim: PracticeSim<BlState> = {
  id: 'blender-sim',
  init: initBlender,
  reduce: reduceBlender,
  fields: blenderFields,
  View: BlenderView,
  guide: blenderGuide,
  summarize: (lesson, s) => (s.rendered ? 'Lesson complete — you rendered your first image.' : `Lesson complete — ${lesson.title}.`),
}
