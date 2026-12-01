import type { PracticeSimulatorId } from '@sherpa/shared'
import { arduinoSim } from '../arduino/arduinoSim'
import { blenderSim } from '../blender/blenderSim'
import { cSim } from '../c/cSim'
import { gitSim } from '../git/gitSim'
import { kicadSim } from '../kicad/kicadSim'
import { linuxSim } from '../linux/linuxSim'
import { octaveSim } from '../octave/octaveSim'
import { pythonSim } from '../python/pythonSim'
import { securitySim } from '../security/securitySim'
import { webSim } from '../web/webSim'
import type { PracticeBase, PracticeSim } from './types'

/** One practice simulator per course. LearnPage looks lessons up here by `lesson.tool`. */
export const PRACTICE_SIMS: Partial<Record<PracticeSimulatorId, PracticeSim<PracticeBase>>> = {
  'git-sim': gitSim as unknown as PracticeSim<PracticeBase>,
  'linux-sim': linuxSim as unknown as PracticeSim<PracticeBase>,
  'octave-sim': octaveSim as unknown as PracticeSim<PracticeBase>,
  'python-sim': pythonSim as unknown as PracticeSim<PracticeBase>,
  'c-sim': cSim as unknown as PracticeSim<PracticeBase>,
  'arduino-sim': arduinoSim as unknown as PracticeSim<PracticeBase>,
  'kicad-sim': kicadSim as unknown as PracticeSim<PracticeBase>,
  'web-sim': webSim as unknown as PracticeSim<PracticeBase>,
  'security-sim': securitySim as unknown as PracticeSim<PracticeBase>,
  'blender-sim': blenderSim as unknown as PracticeSim<PracticeBase>,
}
