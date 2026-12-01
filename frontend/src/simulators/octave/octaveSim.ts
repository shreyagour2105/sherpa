import type { PracticeSim } from '../practice/types'
import { OctaveView } from './OctaveView'
import { initOctave, octaveFields, reduceOctave, type OctaveState } from './octaveModel'

export const octaveSim: PracticeSim<OctaveState> = {
  id: 'octave-sim',
  init: initOctave,
  reduce: reduceOctave,
  fields: octaveFields,
  View: OctaveView,
  summarize: (_lesson, s) =>
    s.figure ? `Lesson complete — you plotted ${s.figure.x.length} points${s.figure.title ? ` titled “${s.figure.title}”` : ''}.` : `Lesson complete — ${s.vars.length} variables in your workspace.`,
}
