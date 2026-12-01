import {
  ARDUINO_TARGET_IDS,
  type ArduinoAction,
  type ArduinoMode,
  type ArduinoTrafficState,
} from '@sherpa/shared'
import type { ArduinoState } from './arduinoAdapter'
import { ARDUINO_SKETCHES } from './sketches'

interface ArduinoSimulatorProps {
  state: ArduinoState
  onAction: (action: ArduinoAction) => void
  onResetAll: () => void
  highlightedTarget?: string | null
  resetLabel?: string
}

const MODE_BUTTONS: { mode: ArduinoMode; targetId: string; label: string }[] = [
  { mode: 'blink', targetId: ARDUINO_TARGET_IDS.exampleBlink, label: 'Blink' },
  { mode: 'button', targetId: ARDUINO_TARGET_IDS.exampleButton, label: 'Button' },
  { mode: 'analog', targetId: ARDUINO_TARGET_IDS.exampleAnalog, label: 'Analogue' },
  { mode: 'pwm', targetId: ARDUINO_TARGET_IDS.examplePwm, label: 'PWM' },
  { mode: 'traffic', targetId: ARDUINO_TARGET_IDS.exampleTraffic, label: 'Traffic light' },
]

const TRAFFIC_LAMPS: { state: ArduinoTrafficState; label: string; colour: string }[] = [
  { state: 'red', label: 'Red', colour: 'bg-red-600' },
  { state: 'yellow', label: 'Yellow', colour: 'bg-amber-400' },
  { state: 'green', label: 'Green', colour: 'bg-green-600' },
]

function Led({ label, on, target }: { label: string; on: boolean; target?: string }) {
  return (
    <div
      data-sherpa-target={target}
      className={[
        'flex items-center justify-between gap-3 rounded-lg border px-4 py-3 transition-colors',
        on ? 'border-[#56764B] bg-[#CEDCC5]/45' : 'border-[#252923]/15 bg-[#FAF9F5]',
      ].join(' ')}
    >
      <div>
        <p className="text-xs font-medium text-[#252923]/70">{label}</p>
        <p className="font-mono text-sm font-semibold text-[#252923]">{on ? 'ON (HIGH)' : 'OFF (LOW)'}</p>
      </div>
      <span
        aria-hidden="true"
        className={[
          'h-5 w-5 rounded-full border transition-all',
          on
            ? 'border-[#56764B] bg-[#56764B] shadow-[0_0_12px_rgba(86,118,75,0.7)]'
            : 'border-[#252923]/25 bg-[#E9E6DC]',
        ].join(' ')}
      />
    </div>
  )
}

function SketchPanel({ mode }: { mode: ArduinoMode }) {
  const sketch = ARDUINO_SKETCHES[mode]
  return (
    <div className="rounded-lg border border-[#252923]/10 bg-[#252923] p-4 font-mono text-xs text-[#F4F2EC]">
      <div className="flex items-center justify-between gap-2">
        <p className="font-sans text-xs font-semibold uppercase tracking-wider text-[#CEDCC5]">{sketch.title} sketch</p>
        <span className="rounded bg-white/10 px-2 py-0.5 font-sans text-[10px] uppercase tracking-wider">C++</span>
      </div>
      <pre className="mt-3 overflow-x-auto leading-relaxed">
        <code>
          <span className="text-[#9ec68c]">void</span> setup() {'{\n'}
          {'  '}
          {sketch.setup.split('\n').join('\n  ')}
          {'\n}\n\n'}
          <span className="text-[#9ec68c]">void</span> loop() {'{\n'}
          {'  '}
          {sketch.loop.split('\n').join('\n  ')}
          {'\n}'}
        </code>
      </pre>
      <p className="mt-3 border-t border-white/10 pt-3 font-sans text-[11px] leading-relaxed text-[#F4F2EC]/75">
        {sketch.note}
      </p>
    </div>
  )
}

export function ArduinoSimulator({
  state,
  onAction,
  onResetAll,
  highlightedTarget,
  resetLabel = 'Reset lesson',
}: ArduinoSimulatorProps) {
  const btnClass = (targetId: string, active = false) =>
    [
      'cursor-pointer rounded border px-3 py-1.5 text-xs font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-45',
      active
        ? 'border-[#56764B] bg-[#56764B] text-white'
        : 'border-[#252923]/15 bg-white text-[#252923] hover:bg-[#F4F2EC]',
      highlightedTarget === targetId ? 'ring-2 ring-[#56764B] ring-offset-1' : '',
    ].join(' ')

  const buttonOn = state.button === 1
  const trafficOn = (lamp: ArduinoTrafficState) => state.trafficState === lamp

  return (
    <section aria-label="Arduino Simulator" className="flex h-full flex-col rounded-lg border border-[#252923]/15 bg-[#F4F2EC]">
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-t-lg border-b border-[#252923]/10 bg-white px-3 py-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {MODE_BUTTONS.map(({ mode, targetId, label }) => (
            <button
              key={mode}
              type="button"
              data-sherpa-target={targetId}
              aria-pressed={state.mode === mode}
              className={btnClass(targetId, state.mode === mode)}
              onClick={() => onAction({ type: 'select_example', target: targetId, example: mode })}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-sherpa-target={ARDUINO_TARGET_IDS.toolbarUpload}
            className={btnClass(ARDUINO_TARGET_IDS.toolbarUpload)}
            onClick={() => onAction({ type: 'upload_sketch', target: ARDUINO_TARGET_IDS.toolbarUpload })}
          >
            Upload sketch
          </button>
          <button
            type="button"
            data-sherpa-target={ARDUINO_TARGET_IDS.toolbarStepLoop}
            disabled={!state.loopRunning}
            className={btnClass(ARDUINO_TARGET_IDS.toolbarStepLoop)}
            onClick={() => onAction({ type: 'step_loop', target: ARDUINO_TARGET_IDS.toolbarStepLoop })}
          >
            Step loop()
          </button>
          <button
            type="button"
            data-sherpa-target={ARDUINO_TARGET_IDS.toolbarReset}
            className={btnClass(ARDUINO_TARGET_IDS.toolbarReset)}
            onClick={() => onAction({ type: 'reset_board', target: ARDUINO_TARGET_IDS.toolbarReset })}
          >
            Reset board
          </button>
          <button
            type="button"
            className="cursor-pointer rounded border border-[#252923]/15 bg-white px-3 py-1.5 text-xs font-medium text-[#252923] hover:bg-[#F4F2EC]"
            onClick={onResetAll}
          >
            {resetLabel}
          </button>
        </div>
      </div>

      <div className="grid min-h-0 flex-1 gap-3 overflow-y-auto p-3 lg:grid-cols-[1.15fr_1fr]">
        <div className="space-y-3">
          <div className="rounded-lg border border-[#252923]/10 bg-white p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-sm font-semibold text-[#252923]">Arduino Uno · simulated board</h2>
                <p className="text-xs text-[#252923]/70">
                  {state.uploaded ? `Running ${ARDUINO_SKETCHES[state.mode].title}; ${state.loopCount} loop() iteration(s).` : 'No sketch uploaded yet. Choose an example, then upload it.'}
                </p>
              </div>
              <span
                className={[
                  'rounded px-2 py-0.5 text-xs font-medium',
                  state.uploaded ? 'bg-[#CEDCC5] text-[#252923]' : 'bg-[#f3e6c8] text-[#5c4413]',
                ].join(' ')}
              >
                {state.uploaded ? 'Sketch running' : 'Waiting for upload'}
              </span>
            </div>

            <div className="mt-4 grid gap-3 sm:grid-cols-2">
              <Led label="Built-in LED · pin 13" on={state.led === 1} target={ARDUINO_TARGET_IDS.ledBuiltin} />
              <div
                className={[
                  'rounded-lg border px-4 py-3',
                  state.loopRunning ? 'border-[#56764B]/40 bg-[#CEDCC5]/25' : 'border-[#252923]/15 bg-[#FAF9F5]',
                ].join(' ')}
              >
                <p className="text-xs font-medium text-[#252923]/70">loop() iterations</p>
                <p className="font-mono text-sm font-semibold text-[#252923]">{state.loopCount}</p>
              </div>
            </div>

            {state.mode === 'button' && (
              <div className="mt-4">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#252923]/65">Digital input</p>
                <button
                  type="button"
                  data-sherpa-target={ARDUINO_TARGET_IDS.button}
                  aria-pressed={buttonOn}
                  onClick={() => onAction({ type: 'toggle_button', target: ARDUINO_TARGET_IDS.button })}
                  className={[
                    'mt-2 flex w-full cursor-pointer items-center justify-between rounded-lg border px-4 py-3 text-left transition-colors',
                    buttonOn
                      ? 'border-[#56764B] bg-[#56764B] text-white'
                      : 'border-[#252923]/20 bg-[#FAF9F5] text-[#252923]',
                    highlightedTarget === ARDUINO_TARGET_IDS.button ? 'ring-2 ring-[#56764B] ring-offset-2' : '',
                  ].join(' ')}
                >
                  <span className="text-sm font-semibold">Push button · pin 2</span>
                  <span className="font-mono text-sm font-bold">{buttonOn ? 'PRESSED · HIGH' : 'RELEASED · LOW'}</span>
                </button>
              </div>
            )}

            {state.mode === 'analog' && (
              <div className="mt-4 rounded-lg border border-[#252923]/10 bg-[#FAF9F5] p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#252923]/65">Analogue input A0</p>
                  <p className="font-mono text-sm font-bold text-[#252923]">{state.analog} / 1023</p>
                </div>
                <div className="mt-2 flex items-center gap-2">
                  <button
                    type="button"
                    data-sherpa-target={ARDUINO_TARGET_IDS.potDecrease}
                    className={btnClass(ARDUINO_TARGET_IDS.potDecrease)}
                    onClick={() =>
                      onAction({ type: 'adjust_potentiometer', target: ARDUINO_TARGET_IDS.potDecrease, delta: -128 })
                    }
                  >
                    −
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={1023}
                    step={1}
                    value={state.analog}
                    data-sherpa-target={ARDUINO_TARGET_IDS.potSlider}
                    aria-label="Analogue input A0"
                    onChange={(event) =>
                      onAction({
                        type: 'set_potentiometer',
                        target: ARDUINO_TARGET_IDS.potSlider,
                        value: Number(event.target.value),
                      })
                    }
                    className="min-w-0 flex-1 accent-[#56764B]"
                  />
                  <button
                    type="button"
                    data-sherpa-target={ARDUINO_TARGET_IDS.potIncrease}
                    className={btnClass(ARDUINO_TARGET_IDS.potIncrease)}
                    onClick={() =>
                      onAction({ type: 'adjust_potentiometer', target: ARDUINO_TARGET_IDS.potIncrease, delta: 128 })
                    }
                  >
                    +
                  </button>
                </div>
                <p className="mt-2 text-xs text-[#252923]/65">
                  Sensor voltage: <span className="font-mono">{((state.analog / 1023) * 5).toFixed(2)} V</span>
                </p>
              </div>
            )}

            {state.mode === 'pwm' && (
              <div className="mt-4 rounded-lg border border-[#252923]/10 bg-[#FAF9F5] p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#252923]/65">PWM output · pin 9</p>
                  <p className="font-mono text-sm font-bold text-[#252923]">{state.pwm} / 255</p>
                </div>
                <div className="mt-3 flex items-center gap-2">
                  <button
                    type="button"
                    data-sherpa-target={ARDUINO_TARGET_IDS.pwmDecrease}
                    className={btnClass(ARDUINO_TARGET_IDS.pwmDecrease)}
                    onClick={() => onAction({ type: 'adjust_pwm', target: ARDUINO_TARGET_IDS.pwmDecrease, delta: -64 })}
                  >
                    Dimmer
                  </button>
                  <div className="h-3 min-w-0 flex-1 overflow-hidden rounded-full bg-[#252923]/10">
                    <div
                      className="h-full rounded-full bg-[#56764B] transition-[width]"
                      style={{ width: `${state.brightness}%` }}
                    />
                  </div>
                  <button
                    type="button"
                    data-sherpa-target={ARDUINO_TARGET_IDS.pwmIncrease}
                    className={btnClass(ARDUINO_TARGET_IDS.pwmIncrease)}
                    onClick={() => onAction({ type: 'adjust_pwm', target: ARDUINO_TARGET_IDS.pwmIncrease, delta: 64 })}
                  >
                    Brighter
                  </button>
                </div>
                <p className="mt-2 text-xs text-[#252923]/65">
                  Visible brightness: <span className="font-mono">{state.brightness}%</span>
                </p>
              </div>
            )}

            {state.mode === 'traffic' && (
              <div className="mt-4 rounded-lg border border-[#252923]/10 bg-[#FAF9F5] p-3">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-[#252923]/65">Traffic light state</p>
                  <p className="font-mono text-sm font-bold text-[#252923]">{state.trafficState.toUpperCase()}</p>
                </div>
                <div className="mt-3 flex items-center justify-center gap-3" aria-label={`Traffic light showing ${state.trafficState}`}>
                  {TRAFFIC_LAMPS.map((lamp) => (
                    <div key={lamp.state} className="flex flex-col items-center gap-1">
                      <span
                        aria-hidden="true"
                        className={[
                          'h-10 w-10 rounded-full border-2 border-[#252923]/20 transition-all',
                          lamp.colour,
                          trafficOn(lamp.state) ? 'opacity-100 shadow-[0_0_14px_rgba(86,118,75,0.65)]' : 'opacity-20',
                        ].join(' ')}
                      />
                      <span className="text-[10px] text-[#252923]/65">{lamp.label}</span>
                    </div>
                  ))}
                </div>
                <div className="mt-3 flex flex-wrap items-center justify-center gap-2">
                  <button
                    type="button"
                    data-sherpa-target={ARDUINO_TARGET_IDS.trafficNext}
                    className={btnClass(ARDUINO_TARGET_IDS.trafficNext)}
                    onClick={() => onAction({ type: 'advance_traffic', target: ARDUINO_TARGET_IDS.trafficNext })}
                  >
                    Next light
                  </button>
                  <span className="text-xs text-[#252923]/65">Completed cycles: {state.trafficCycle}</span>
                </div>
              </div>
            )}

            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#252923]/10 pt-3 text-xs text-[#252923]/75">
              <span>
                Loop: <strong>{state.loopRunning ? 'running' : 'stopped'}</strong>
              </span>
              {state.lastAction?.message && (
                <span className={state.lastAction.ok ? 'font-medium text-[#56764B]' : 'font-medium text-red-700'}>
                  {state.lastAction.message}
                </span>
              )}
            </div>
          </div>

          <SketchPanel mode={state.mode} />
        </div>

        <div className="flex flex-col rounded-lg border border-[#252923]/10 bg-white p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#252923]">Serial Monitor</h2>
            <button
              type="button"
              data-sherpa-target={ARDUINO_TARGET_IDS.serialToggle}
              aria-pressed={state.serialOpen}
              className={btnClass(ARDUINO_TARGET_IDS.serialToggle, state.serialOpen)}
              onClick={() => onAction({ type: 'toggle_serial', target: ARDUINO_TARGET_IDS.serialToggle })}
            >
              {state.serialOpen ? 'Close monitor' : 'Open monitor'}
            </button>
          </div>
          <p className="mt-1 text-xs text-[#252923]/70">
            9600 baud · the simulated sketch prints one reading per loop when the monitor is open.
          </p>

          <div className="mt-4 flex min-h-32 flex-1 flex-col rounded-lg border border-[#252923]/15 bg-[#252923] p-3 font-mono text-xs text-[#CEDCC5]">
            <p className="text-[10px] uppercase tracking-wider text-white/45">Serial output</p>
            <p className="mt-2" aria-live="polite">
              {state.serialOpen
                ? state.serialValue === null
                  ? 'Monitor open. Run loop() or press Read serial to print a value.'
                  : `> ${state.serialValue}`
                : 'Monitor closed.'}
            </p>
          </div>

          <button
            type="button"
            data-sherpa-target={ARDUINO_TARGET_IDS.serialRead}
            className={`${btnClass(ARDUINO_TARGET_IDS.serialRead)} mt-3 w-full`}
            onClick={() => onAction({ type: 'read_serial', target: ARDUINO_TARGET_IDS.serialRead })}
          >
            Read serial
          </button>

          <div className="mt-4 rounded-lg border border-[#252923]/10 bg-[#FAF9F5] p-3 text-xs leading-relaxed text-[#252923]/75">
            <p className="font-semibold text-[#252923]">Embedded checklist</p>
            <ul className="mt-2 space-y-1">
              <li>1. Choose the sketch that matches the wiring.</li>
              <li>2. Upload it so setup() runs once.</li>
              <li>3. Step loop() and watch the outputs.</li>
              <li>4. Read the Serial Monitor for sensor values.</li>
            </ul>
          </div>
        </div>
      </div>
    </section>
  )
}
