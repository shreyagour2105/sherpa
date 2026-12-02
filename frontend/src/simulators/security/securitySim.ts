import type { PracticeSim } from '../practice/types'
import { SecurityView } from './SecurityView'
import { initSecurity, reduceSecurity, securityFields, securityGuide, type SecState } from './securityModel'

export const securitySim: PracticeSim<SecState> = {
  id: 'security-sim',
  init: initSecurity,
  reduce: reduceSecurity,
  fields: securityFields,
  View: SecurityView,
  guide: securityGuide,
  summarize: () => 'Lesson complete — you found the flaw, fixed it and proved the fix works.',
}
