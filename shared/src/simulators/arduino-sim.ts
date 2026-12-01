import { z } from 'zod'
import type { SimulatorCapabilities, TargetSpec } from '../capabilities'

/**
 * Contract for the Sherpa Arduino & Embedded Systems practice simulator
 * ("arduino-sim").
 *
 * The simulator is deterministic: learners upload one of five small example
 * sketches, then drive the board with explicit loop steps, inputs and serial
 * reads. No host hardware and no real serial port are involved.
 */

export const ARDUINO_MODES = ['blink', 'button', 'analog', 'pwm', 'traffic'] as const
export const ArduinoModeSchema = z.enum(ARDUINO_MODES)
export type ArduinoMode = z.infer<typeof ArduinoModeSchema>

export const ARDUINO_TRAFFIC_STATES = ['red', 'yellow', 'green'] as const
export const ArduinoTrafficStateSchema = z.enum(ARDUINO_TRAFFIC_STATES)
export type ArduinoTrafficState = z.infer<typeof ArduinoTrafficStateSchema>

export const ARDUINO_TARGET_IDS = {
  exampleBlink: 'arduino.example.blink',
  exampleButton: 'arduino.example.button',
  exampleAnalog: 'arduino.example.analog',
  examplePwm: 'arduino.example.pwm',
  exampleTraffic: 'arduino.example.traffic',
  toolbarUpload: 'arduino.toolbar.upload',
  toolbarStepLoop: 'arduino.toolbar.step-loop',
  toolbarReset: 'arduino.toolbar.reset',
  ledBuiltin: 'arduino.led.builtin',
  button: 'arduino.button',
  potSlider: 'arduino.pot.slider',
  potIncrease: 'arduino.pot.increase',
  potDecrease: 'arduino.pot.decrease',
  serialToggle: 'arduino.serial.toggle',
  serialRead: 'arduino.serial.read',
  pwmIncrease: 'arduino.pwm.increase',
  pwmDecrease: 'arduino.pwm.decrease',
  trafficNext: 'arduino.traffic.next',
  trafficReset: 'arduino.traffic.reset',
} as const

const ALL_ARDUINO_TARGETS = Object.values(ARDUINO_TARGET_IDS) as [string, ...string[]]
export const ArduinoTargetIdSchema = z.enum(ALL_ARDUINO_TARGETS)

const t = (id: string, label: string): TargetSpec => ({
  id,
  label,
  kind: 'dom',
  ghostActions: ['click', 'point'],
})

const arduinoTargets: TargetSpec[] = [
  t(ARDUINO_TARGET_IDS.exampleBlink, 'Blink example sketch'),
  t(ARDUINO_TARGET_IDS.exampleButton, 'Button input example sketch'),
  t(ARDUINO_TARGET_IDS.exampleAnalog, 'Analogue sensor example sketch'),
  t(ARDUINO_TARGET_IDS.examplePwm, 'PWM brightness example sketch'),
  t(ARDUINO_TARGET_IDS.exampleTraffic, 'Traffic light example sketch'),
  t(ARDUINO_TARGET_IDS.toolbarUpload, 'Upload sketch to the board'),
  t(ARDUINO_TARGET_IDS.toolbarStepLoop, 'Run one loop() iteration'),
  t(ARDUINO_TARGET_IDS.toolbarReset, 'Reset the board'),
  t(ARDUINO_TARGET_IDS.ledBuiltin, 'Built-in LED on pin 13'),
  t(ARDUINO_TARGET_IDS.button, 'Push button on pin 2'),
  t(ARDUINO_TARGET_IDS.potSlider, 'Analogue input slider'),
  t(ARDUINO_TARGET_IDS.potIncrease, 'Increase analogue input'),
  t(ARDUINO_TARGET_IDS.potDecrease, 'Decrease analogue input'),
  t(ARDUINO_TARGET_IDS.serialToggle, 'Open or close the Serial Monitor'),
  t(ARDUINO_TARGET_IDS.serialRead, 'Read the latest serial value'),
  t(ARDUINO_TARGET_IDS.pwmIncrease, 'Increase PWM duty cycle'),
  t(ARDUINO_TARGET_IDS.pwmDecrease, 'Decrease PWM duty cycle'),
  t(ARDUINO_TARGET_IDS.trafficNext, 'Advance the traffic light state'),
  t(ARDUINO_TARGET_IDS.trafficReset, 'Reset the traffic light sequence'),
]

export const ARDUINO_ACTION_TYPES = [
  'select_example',
  'upload_sketch',
  'step_loop',
  'toggle_button',
  'adjust_potentiometer',
  'set_potentiometer',
  'toggle_serial',
  'read_serial',
  'adjust_pwm',
  'advance_traffic',
  'reset_board',
] as const

const target = ArduinoTargetIdSchema
export const ArduinoActionSchema = z.discriminatedUnion('type', [
  z.object({ type: z.literal('select_example'), target, example: ArduinoModeSchema }).strict(),
  z.object({ type: z.literal('upload_sketch'), target }).strict(),
  z.object({ type: z.literal('step_loop'), target }).strict(),
  z.object({ type: z.literal('toggle_button'), target }).strict(),
  z.object({ type: z.literal('adjust_potentiometer'), target, delta: z.number().int().min(-256).max(256) }).strict(),
  z.object({ type: z.literal('set_potentiometer'), target, value: z.number().int().min(0).max(1023) }).strict(),
  z.object({ type: z.literal('toggle_serial'), target }).strict(),
  z.object({ type: z.literal('read_serial'), target }).strict(),
  z.object({ type: z.literal('adjust_pwm'), target, delta: z.number().int().min(-64).max(64) }).strict(),
  z.object({ type: z.literal('advance_traffic'), target }).strict(),
  z.object({ type: z.literal('reset_board'), target }).strict(),
])
export type ArduinoAction = z.infer<typeof ArduinoActionSchema>

export const ARDUINO_CAPABILITIES: SimulatorCapabilities = {
  id: 'arduino-sim',
  label: 'Arduino & embedded systems simulator',
  status: 'available',
  targets: arduinoTargets,
  neutralTargets: [ARDUINO_TARGET_IDS.toolbarReset, ARDUINO_TARGET_IDS.trafficReset],
  actions: ARDUINO_ACTION_TYPES,
  fields: {
    mode: { type: 'enum', values: ARDUINO_MODES, description: 'Active example sketch' },
    'sketch.uploaded': { type: 'boolean', description: 'Whether the sketch has been uploaded to the board' },
    'loop.running': { type: 'boolean', description: 'Whether the uploaded sketch is running' },
    'loop.count': {
      type: 'number',
      min: 0,
      max: 999,
      description: 'Number of loop() iterations run in this session',
    },
    'led.builtin': { type: 'number', min: 0, max: 1, description: 'Built-in LED state (0 = OFF, 1 = ON)' },
    'input.button': { type: 'number', min: 0, max: 1, description: 'Push-button state (0 = released, 1 = pressed)' },
    'input.analog': {
      type: 'number',
      min: 0,
      max: 1023,
      description: 'Analogue-to-digital reading on A0 (0-1023)',
    },
    'serial.open': { type: 'boolean', description: 'Whether the Serial Monitor is open' },
    'serial.value': {
      type: 'number',
      min: 0,
      max: 1023,
      nullable: true,
      description: 'Latest value printed to the Serial Monitor',
    },
    'output.pwm': { type: 'number', min: 0, max: 255, description: 'PWM duty cycle written with analogWrite()' },
    'output.brightness': {
      type: 'number',
      min: 0,
      max: 100,
      description: 'Visible LED brightness as a percentage of the PWM duty cycle',
    },
    'traffic.state': {
      type: 'enum',
      values: ARDUINO_TRAFFIC_STATES,
      description: 'Current traffic light state',
    },
    'traffic.cycle': {
      type: 'number',
      min: 0,
      max: 99,
      description: 'Completed red → green → yellow → red cycles',
    },
  },
}
