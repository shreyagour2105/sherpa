import type { PracticeSim } from '../practice/types'
import { LinuxView } from './LinuxView'
import { initLinux, linuxFields, reduceLinux, type LinuxState } from './linuxModel'

export const linuxSim: PracticeSim<LinuxState> = {
  id: 'linux-sim',
  init: initLinux,
  reduce: reduceLinux,
  fields: linuxFields,
  View: LinuxView,
}
