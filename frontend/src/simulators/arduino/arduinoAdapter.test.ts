import { ARDUINO_TARGET_IDS } from '@sherpa/shared'
import { describe, expect, it } from 'vitest'
import { applyArduinoAction, arduinoFields, createInitialArduinoState } from './arduinoAdapter'

const targets = ARDUINO_TARGET_IDS

describe('Arduino adapter', () => {
  it('starts with an empty, stopped board', () => {
    const state = createInitialArduinoState()
    expect(state.mode).toBe('blink')
    expect(state.uploaded).toBe(false)
    expect(state.loopRunning).toBe(false)
    expect(arduinoFields(state)).toMatchObject({
      mode: 'blink',
      'sketch.uploaded': false,
      'loop.running': false,
      'loop.count': 0,
      'led.builtin': 0,
      'input.button': 0,
      'input.analog': 0,
      'serial.open': false,
      'serial.value': null,
      'output.pwm': 0,
      'output.brightness': 0,
      'traffic.state': 'red',
      'traffic.cycle': 0,
    })
  })

  it('toggles the built-in LED when the Blink sketch runs loop()', () => {
    let state = createInitialArduinoState()
    state = applyArduinoAction(state, { type: 'upload_sketch', target: targets.toolbarUpload })
    expect(arduinoFields(state)).toMatchObject({ 'sketch.uploaded': true, 'loop.running': true })

    state = applyArduinoAction(state, { type: 'step_loop', target: targets.toolbarStepLoop })
    expect(arduinoFields(state)).toMatchObject({ 'loop.count': 1, 'led.builtin': 1 })

    state = applyArduinoAction(state, { type: 'step_loop', target: targets.toolbarStepLoop })
    expect(arduinoFields(state)).toMatchObject({ 'loop.count': 2, 'led.builtin': 0 })
  })

  it('mirrors a digital input only in Button mode', () => {
    let state = createInitialArduinoState()
    state = applyArduinoAction(state, { type: 'select_example', target: targets.exampleButton, example: 'button' })
    state = applyArduinoAction(state, { type: 'upload_sketch', target: targets.toolbarUpload })
    state = applyArduinoAction(state, { type: 'toggle_button', target: targets.button })

    expect(arduinoFields(state)).toMatchObject({ 'input.button': 1, 'led.builtin': 1 })

    state = applyArduinoAction(state, { type: 'toggle_button', target: targets.button })
    expect(arduinoFields(state)).toMatchObject({ 'input.button': 0, 'led.builtin': 0 })
  })

  it('reads and prints an analogue value on demand', () => {
    let state = createInitialArduinoState()
    state = applyArduinoAction(state, { type: 'select_example', target: targets.exampleAnalog, example: 'analog' })
    state = applyArduinoAction(state, { type: 'upload_sketch', target: targets.toolbarUpload })
    state = applyArduinoAction(state, { type: 'toggle_serial', target: targets.serialToggle })
    state = applyArduinoAction(state, { type: 'adjust_potentiometer', target: targets.potIncrease, delta: 128 })
    state = applyArduinoAction(state, { type: 'set_potentiometer', target: targets.potSlider, value: 900 })
    state = applyArduinoAction(state, { type: 'read_serial', target: targets.serialRead })

    expect(arduinoFields(state)).toMatchObject({
      'input.analog': 900,
      'serial.open': true,
      'serial.value': 900,
    })
  })

  it('maps PWM duty cycle to visible brightness', () => {
    let state = createInitialArduinoState()
    state = applyArduinoAction(state, { type: 'select_example', target: targets.examplePwm, example: 'pwm' })
    state = applyArduinoAction(state, { type: 'upload_sketch', target: targets.toolbarUpload })
    state = applyArduinoAction(state, { type: 'adjust_pwm', target: targets.pwmIncrease, delta: 64 })
    expect(arduinoFields(state)).toMatchObject({ 'output.pwm': 64, 'output.brightness': 25 })

    state = applyArduinoAction(state, { type: 'adjust_pwm', target: targets.pwmIncrease, delta: 64 })
    state = applyArduinoAction(state, { type: 'adjust_pwm', target: targets.pwmIncrease, delta: 64 })
    expect(arduinoFields(state)).toMatchObject({ 'output.pwm': 192, 'output.brightness': 75 })

    state = applyArduinoAction(state, { type: 'adjust_pwm', target: targets.pwmDecrease, delta: -64 })
    expect(arduinoFields(state)).toMatchObject({ 'output.pwm': 128, 'output.brightness': 50 })
  })

  it('cycles the traffic light and counts complete cycles', () => {
    let state = createInitialArduinoState()
    state = applyArduinoAction(state, { type: 'select_example', target: targets.exampleTraffic, example: 'traffic' })
    state = applyArduinoAction(state, { type: 'upload_sketch', target: targets.toolbarUpload })
    state = applyArduinoAction(state, { type: 'advance_traffic', target: targets.trafficNext })
    expect(arduinoFields(state)['traffic.state']).toBe('green')

    state = applyArduinoAction(state, { type: 'advance_traffic', target: targets.trafficNext })
    expect(arduinoFields(state)['traffic.state']).toBe('yellow')

    state = applyArduinoAction(state, { type: 'advance_traffic', target: targets.trafficNext })
    expect(arduinoFields(state)).toMatchObject({ 'traffic.state': 'red', 'traffic.cycle': 1 })
  })

  it('rejects actions that need a different sketch or an upload', () => {
    let state = createInitialArduinoState()
    state = applyArduinoAction(state, { type: 'step_loop', target: targets.toolbarStepLoop })
    expect(state.lastAction).toMatchObject({ ok: false })

    state = applyArduinoAction(state, { type: 'read_serial', target: targets.serialRead })
    expect(state.lastAction).toMatchObject({ ok: false })

    state = applyArduinoAction(state, { type: 'adjust_pwm', target: targets.pwmIncrease, delta: 64 })
    expect(state.lastAction).toMatchObject({ ok: false, message: expect.stringContaining('PWM') })

    state = applyArduinoAction(state, { type: 'reset_board', target: targets.toolbarReset })
    expect(state.uploaded).toBe(false)
    expect(state.lastAction).toMatchObject({ ok: true, message: 'Board reset.' })
  })
})
