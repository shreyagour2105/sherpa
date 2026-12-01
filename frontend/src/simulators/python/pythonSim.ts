import type { PracticeSim } from '../practice/types'
import { PythonView } from './PythonView'
import { initPython, pythonFields, reducePython, type PyState } from './pyModel'

export const pythonSim: PracticeSim<PyState> = {
  id: 'python-sim',
  init: initPython,
  reduce: reducePython,
  fields: pythonFields,
  View: PythonView,
  summarize: (lesson, s) => `Lesson complete — ${lesson.title}. You made ${s.vars.length} variable${s.vars.length === 1 ? '' : 's'} and printed ${s.printed} line${s.printed === 1 ? '' : 's'}.`,
}
