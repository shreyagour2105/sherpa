import type { PracticeSim } from '../practice/types'
import { GitView } from './GitView'
import { gitFields, initGit, reduceGit, type GitState } from './gitModel'

export const gitSim: PracticeSim<GitState> = {
  id: 'git-sim',
  init: initGit,
  reduce: reduceGit,
  fields: gitFields,
  View: GitView,
  summarize: (lesson, s) => {
    const n = s.order.length
    return n ? `Lesson complete — your repository has ${n} commit${n === 1 ? '' : 's'} on ${Object.keys(s.branches).length} branch${Object.keys(s.branches).length === 1 ? '' : 'es'}.` : `Lesson complete — ${lesson.title}.`
  },
}
