import type { PracticeSim } from '../practice/types'
import { ArduinoView } from './ArduinoView'
import { arduinoFields, boardBehaviour, initArduino, reduceArduino, type ArdState } from './arduinoModel'

export const arduinoSim: PracticeSim<ArdState> = {
  id: 'arduino-sim',
  init: initArduino,
  reduce: reduceArduino,
  fields: arduinoFields,
  View: ArduinoView,
  summarize: (lesson, s) => {
    const b = boardBehaviour(s)
    if (b.printing) return 'Lesson complete — your board is reading the knob and printing it to the Serial Monitor.'
    if (b.blinking) return `Lesson complete — your LED blinks every ${b.blinkMs} ms.`
    return `Lesson complete — ${lesson.title}.`
  },
}
