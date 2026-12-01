import {
  ARDUINO_CAPABILITIES,
  ARDUINO_TARGET_IDS,
  type ArduinoAction,
  type ArduinoMode,
  type ArduinoTrafficState,
  type FieldMap,
} from '@sherpa/shared'
import type { ActionResult, SimulatorAdapter } from '../../engine/simulatorAdapter'

export interface ArduinoState {
  version: 1
  mode: ArduinoMode
  uploaded: boolean
  loopRunning: boolean
  loopCount: number
  led: 0 | 1
  button: 0 | 1
  analog: number
  serialOpen: boolean
  serialValue: number | null
  pwm: number
  brightness: number
  trafficState: ArduinoTrafficState
  trafficCycle: number
  revision: number
  lastAction: ActionResult | null
}

const MODE_LABEL: Record<ArduinoMode, string> = {
  blink: 'Blink',
  button: 'Button input',
  analog: 'Analogue sensor',
  pwm: 'PWM brightness',
  traffic: 'Traffic light',
}

const nextTrafficState: Record<ArduinoTrafficState, ArduinoTrafficState> = {
  red: 'green',
  green: 'yellow',
  yellow: 'red',
}

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

function brightnessForPwm(pwm: number): number {
  return Math.round((pwm / 255) * 100)
}

export function createInitialArduinoState(): ArduinoState {
  return {
    version: 1,
    mode: 'blink',
    uploaded: false,
    loopRunning: false,
    loopCount: 0,
    led: 0,
    button: 0,
    analog: 0,
    serialOpen: false,
    serialValue: null,
    pwm: 0,
    brightness: 0,
    trafficState: 'red',
    trafficCycle: 0,
    revision: 0,
    lastAction: null,
  }
}

function withLastAction(state: ArduinoState, action: ArduinoAction, ok: boolean, message: string): ArduinoState {
  return {
    ...state,
    revision: state.revision + 1,
    lastAction: { type: action.type, target: action.target, ok, message },
  }
}

export function applyArduinoAction(state: ArduinoState, action: ArduinoAction): ArduinoState {
  const revision = state.revision + 1

  switch (action.type) {
    case 'reset_board': {
      return {
        ...createInitialArduinoState(),
        revision,
        lastAction: { type: action.type, target: action.target, ok: true, message: 'Board reset.' },
      }
    }

    case 'select_example': {
      return {
        ...createInitialArduinoState(),
        mode: action.example,
        revision,
        lastAction: {
          type: action.type,
          target: action.target,
          ok: true,
          message: `Loaded the ${MODE_LABEL[action.example]} sketch. Upload it to start loop().`,
        },
      }
    }

    case 'upload_sketch': {
      return {
        ...state,
        uploaded: true,
        loopRunning: true,
        loopCount: 0,
        led: state.mode === 'button' ? state.button : 0,
        pwm: 0,
        brightness: 0,
        serialValue: null,
        trafficState: 'red',
        trafficCycle: 0,
        revision,
        lastAction: {
          type: action.type,
          target: action.target,
          ok: true,
          message: `Uploaded the ${MODE_LABEL[state.mode]} sketch. setup() ran and loop() is running.`,
        },
      }
    }

    case 'step_loop': {
      if (!state.uploaded || !state.loopRunning) {
        return withLastAction(state, action, false, 'Upload the sketch before running loop().')
      }
      const loopCount = state.loopCount + 1
      const led = state.mode === 'blink' ? (state.led === 1 ? 0 : 1) : state.mode === 'button' ? state.button : state.led
      const serialValue =
        state.mode === 'analog' && state.serialOpen ? state.analog : state.serialValue
      return {
        ...state,
        loopCount,
        led,
        serialValue,
        revision,
        lastAction: {
          type: action.type,
          target: action.target,
          ok: true,
          message: `loop() iteration ${loopCount} complete.`,
        },
      }
    }

    case 'toggle_button': {
      const button: 0 | 1 = state.button === 1 ? 0 : 1
      const mirror = state.mode === 'button' && state.uploaded
      const led = mirror ? button : state.led
      return {
        ...state,
        button,
        led,
        revision,
        lastAction: {
          type: action.type,
          target: action.target,
          ok: true,
          message: mirror
            ? `Button ${button === 1 ? 'pressed' : 'released'}; pin 2 is ${button === 1 ? 'HIGH' : 'LOW'} and the built-in LED is ${led === 1 ? 'ON' : 'OFF'}.`
            : `Button ${button === 1 ? 'pressed' : 'released'}. Load the Button sketch to mirror it on the LED.`,
        },
      }
    }

    case 'adjust_potentiometer': {
      if (state.mode !== 'analog') {
        return withLastAction(state, action, false, 'Load the Analogue sensor sketch before using input A0.')
      }
      const analog = clamp(state.analog + action.delta, 0, 1023)
      return {
        ...state,
        analog,
        revision,
        lastAction: {
          type: action.type,
          target: action.target,
          ok: true,
          message: `A0 reading: ${analog} (about ${((analog / 1023) * 5).toFixed(2)} V).`,
        },
      }
    }

    case 'set_potentiometer': {
      if (state.mode !== 'analog') {
        return withLastAction(state, action, false, 'Load the Analogue sensor sketch before using input A0.')
      }
      const analog = clamp(action.value, 0, 1023)
      return {
        ...state,
        analog,
        revision,
        lastAction: {
          type: action.type,
          target: action.target,
          ok: true,
          message: `A0 reading: ${analog} (about ${((analog / 1023) * 5).toFixed(2)} V).`,
        },
      }
    }

    case 'toggle_serial': {
      const serialOpen = !state.serialOpen
      return {
        ...state,
        serialOpen,
        serialValue: serialOpen ? state.serialValue : null,
        revision,
        lastAction: {
          type: action.type,
          target: action.target,
          ok: true,
          message: serialOpen ? 'Serial Monitor opened at 9600 baud.' : 'Serial Monitor closed.',
        },
      }
    }

    case 'read_serial': {
      if (!state.serialOpen) {
        return withLastAction(state, action, false, 'Open the Serial Monitor before reading a value.')
      }
      if (!state.uploaded) {
        return withLastAction(state, action, false, 'Upload the sketch before reading the Serial Monitor.')
      }
      if (state.mode !== 'analog') {
        return withLastAction(state, action, false, 'Only the Analogue sensor sketch prints a value in this simulator.')
      }
      return {
        ...state,
        serialValue: state.analog,
        revision,
        lastAction: {
          type: action.type,
          target: action.target,
          ok: true,
          message: `Serial Monitor → ${state.analog}`,
        },
      }
    }

    case 'adjust_pwm': {
      if (state.mode !== 'pwm') {
        return withLastAction(state, action, false, 'Load the PWM brightness sketch before calling analogWrite().')
      }
      if (!state.uploaded) {
        return withLastAction(state, action, false, 'Upload the PWM sketch before changing the duty cycle.')
      }
      const pwm = clamp(state.pwm + action.delta, 0, 255)
      const brightness = brightnessForPwm(pwm)
      return {
        ...state,
        pwm,
        brightness,
        revision,
        lastAction: {
          type: action.type,
          target: action.target,
          ok: true,
          message: `analogWrite(9, ${pwm}); LED brightness ${brightness}%.`,
        },
      }
    }

    case 'advance_traffic': {
      if (state.mode !== 'traffic') {
        return withLastAction(state, action, false, 'Load the Traffic light sketch before advancing the sequence.')
      }
      if (!state.uploaded) {
        return withLastAction(state, action, false, 'Upload the Traffic light sketch before advancing the sequence.')
      }
      const trafficState = nextTrafficState[state.trafficState]
      const trafficCycle = state.trafficCycle + (trafficState === 'red' ? 1 : 0)
      return {
        ...state,
        trafficState,
        trafficCycle,
        revision,
        lastAction: {
          type: action.type,
          target: action.target,
          ok: true,
          message: `Traffic light: ${trafficState.toUpperCase()}.`,
        },
      }
    }
  }
}

export function arduinoFields(state: ArduinoState): FieldMap {
  return {
    mode: state.mode,
    'sketch.uploaded': state.uploaded,
    'loop.running': state.loopRunning,
    'loop.count': state.loopCount,
    'led.builtin': state.led,
    'input.button': state.button,
    'input.analog': state.analog,
    'serial.open': state.serialOpen,
    'serial.value': state.serialValue,
    'output.pwm': state.pwm,
    'output.brightness': state.brightness,
    'traffic.state': state.trafficState,
    'traffic.cycle': state.trafficCycle,
  }
}

export const arduinoAdapter: SimulatorAdapter<ArduinoState, ArduinoAction> = {
  id: 'arduino-sim',
  capabilities: ARDUINO_CAPABILITIES,
  createInitialState: createInitialArduinoState,
  applyAction: applyArduinoAction,
  getFields: arduinoFields,
  getLastAction: (state) => state.lastAction,
}

export { ARDUINO_TARGET_IDS }
