import type { PracticeSim } from '../practice/types'
import { KicadView } from './KicadView'
import { initKicad, kicadFields, kicadGuide, reduceKicad, type KcState } from './kicadModel'

export const kicadSim: PracticeSim<KcState> = {
  id: 'kicad-sim',
  init: initKicad,
  reduce: reduceKicad,
  fields: kicadFields,
  View: KicadView,
  guide: kicadGuide,
  summarize: (lesson, s) =>
    s.drc.status === 'pass'
      ? 'Lesson complete — your board is fully routed and passes the design rules check.'
      : s.fpApplied.R1 && lesson.id === 'kicad-footprints'
        ? `Lesson complete — R1 uses ${s.fpApplied.R1} and D1 uses ${s.fpApplied.D1}.`
        : s.erc.status === 'pass'
          ? 'Lesson complete — your circuit is wired and passes the electrical rules check.'
          : `Lesson complete — ${lesson.title}.`,
}
