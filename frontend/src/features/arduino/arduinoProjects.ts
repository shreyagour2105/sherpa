import type { ArduinoMode } from '@sherpa/shared'

export interface ArduinoProject {
  id: string
  title: string
  mode: ArduinoMode
  summary: string
  goal: string
  skills: string[]
  steps: string[]
  checkpoints: string[]
}

/**
 * Three open-ended mini projects that reuse the same five simulated sketches.
 * They are deliberately short: each one should take 10–20 minutes in the lab.
 */
export const ARDUINO_PROJECTS: readonly ArduinoProject[] = [
  {
    id: 'night-light',
    title: 'Night Light',
    mode: 'analog',
    summary: 'Read a light sensor and print the changing value to the Serial Monitor.',
    goal: 'Use analogRead() to detect how bright the room is, then decide when a lamp should switch on.',
    skills: ['analogue input', 'Serial Monitor', 'thresholds'],
    steps: [
      'Open the Analogue sketch and upload it.',
      'Open the Serial Monitor so you can see the readings.',
      'Move the A0 slider from dark to bright and record three values.',
      'Choose a threshold value that separates dark from bright.',
    ],
    checkpoints: [
      'The monitor shows a number between 0 and 1023.',
      'The reading changes when the slider moves.',
      'You can explain why a threshold is compared with > or < in code.',
    ],
  },
  {
    id: 'button-lamp',
    title: 'Button-Controlled Lamp',
    mode: 'button',
    summary: 'Mirror a push button on the built-in LED and reason about digital input.',
    goal: 'Read a digital input on pin 2 and use it to control an output on pin 13.',
    skills: ['digital input', 'digital output', 'pull-up logic'],
    steps: [
      'Open the Button sketch and upload it.',
      'Press and release the button while watching the LED.',
      'Explain what HIGH and LOW mean for the input and output pins.',
      'Decide whether the real circuit needs a pull-up or pull-down resistor.',
    ],
    checkpoints: [
      'The LED is ON while the button is pressed.',
      'The LED returns to OFF when the button is released.',
      'You can name the two pins used by the sketch.',
    ],
  },
  {
    id: 'traffic-controller',
    title: 'Traffic Light Controller',
    mode: 'traffic',
    summary: 'Build a tiny state machine that cycles red, green and yellow lamps.',
    goal: 'Store the current lamp in a variable and advance it in a safe, repeatable order.',
    skills: ['state machines', 'timing', 'multiple outputs'],
    steps: [
      'Open the Traffic light sketch and upload it.',
      'Advance the light through a complete red → green → yellow → red cycle.',
      'Write down the order and the condition that moves to the next state.',
      'Sketch how millis() could replace the manual Next light button.',
    ],
    checkpoints: [
      'Exactly one lamp is active at each state.',
      'The sequence returns to red after yellow.',
      'You can describe the role of the state variable.',
    ],
  },
]
