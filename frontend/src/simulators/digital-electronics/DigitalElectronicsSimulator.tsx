import { DE_TARGET_IDS, type DeAction } from '@sherpa/shared'
import { buildActiveCircuitConfig, type DeState } from './deAdapter'
import {
  GATE_METADATA,
  evaluateGate,
  evaluateHalfAdder,
  getRequiredInputCount,
  validateCircuit,
  type Bit,
  type GateType,
} from './index'

interface DigitalElectronicsSimulatorProps {
  state: DeState
  onAction: (action: DeAction) => void
  onResetAll: () => void
  highlightedTarget?: string | null
}

const GATE_BUTTONS: { gate: GateType; targetId: (typeof DE_TARGET_IDS)[keyof typeof DE_TARGET_IDS] }[] = [
  { gate: 'AND', targetId: DE_TARGET_IDS.gateAnd },
  { gate: 'OR', targetId: DE_TARGET_IDS.gateOr },
  { gate: 'NOT', targetId: DE_TARGET_IDS.gateNot },
  { gate: 'NAND', targetId: DE_TARGET_IDS.gateNand },
  { gate: 'NOR', targetId: DE_TARGET_IDS.gateNor },
  { gate: 'XOR', targetId: DE_TARGET_IDS.gateXor },
  { gate: 'XNOR', targetId: DE_TARGET_IDS.gateXnor },
]

function SignalLed({ label, value }: { label: string; value: Bit }) {
  const high = value === 1
  return (
    <div
      className={[
        'flex items-center justify-between gap-3 rounded-lg border px-4 py-3 transition-colors',
        high ? 'border-[#56764B] bg-[#CEDCC5]/45' : 'border-[#252923]/15 bg-white',
      ].join(' ')}
    >
      <div>
        <p className="text-xs font-medium text-[#252923]/70">{label}</p>
        <p className="font-mono text-sm font-semibold text-[#252923]">{high ? '1 (HIGH)' : '0 (LOW)'}</p>
      </div>
      <span
        aria-hidden="true"
        className={[
          'h-5 w-5 rounded-full border transition-all',
          high ? 'border-[#56764B] bg-[#56764B] shadow-[0_0_10px_rgba(86,118,75,0.6)]' : 'border-[#252923]/25 bg-[#F4F2EC]',
        ].join(' ')}
      />
    </div>
  )
}

export function DigitalElectronicsSimulator({
  state,
  onAction,
  onResetAll,
  highlightedTarget,
}: DigitalElectronicsSimulatorProps) {
  const isHalfAdder = state.mode === 'half-adder'
  const inputCount = isHalfAdder ? 2 : getRequiredInputCount(state.gateType)
  const expectedComboTotal = inputCount === 1 ? 2 : 4

  const validation = validateCircuit(buildActiveCircuitConfig(state))
  const singleOutput: Bit = evaluateGate(
    state.gateType,
    inputCount === 1 ? [state.inputA] : [state.inputA, state.inputB],
  )
  const halfAdderOut = evaluateHalfAdder({ a: state.inputA, b: state.inputB })

  const btnClass = (targetId: string, active = false) =>
    [
      'px-3 py-1.5 text-xs font-medium rounded border transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed',
      active ? 'bg-[#56764B] text-white border-[#56764B]' : 'bg-white text-[#252923] border-[#252923]/15 hover:bg-[#F4F2EC]',
      highlightedTarget === targetId ? 'ring-2 ring-[#56764B] ring-offset-1' : '',
    ].join(' ')

  return (
    <section
      aria-label="Digital Electronics Simulator"
      className="flex h-full flex-col rounded-lg border border-[#252923]/15 bg-[#F4F2EC]"
    >
      {/* Top toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-t-lg border-b border-[#252923]/10 bg-white px-3 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            data-sherpa-target={DE_TARGET_IDS.modeSingle}
            className={btnClass(DE_TARGET_IDS.modeSingle, !isHalfAdder)}
            onClick={() => onAction({ type: 'select_mode', target: DE_TARGET_IDS.modeSingle, mode: 'single-gate' })}
          >
            Logic Gates
          </button>
          <button
            type="button"
            data-sherpa-target={DE_TARGET_IDS.modeHalfAdder}
            className={btnClass(DE_TARGET_IDS.modeHalfAdder, isHalfAdder)}
            onClick={() => onAction({ type: 'select_mode', target: DE_TARGET_IDS.modeHalfAdder, mode: 'half-adder' })}
          >
            Half-Adder
          </button>

          {!isHalfAdder && (
            <div className="ml-1 flex flex-wrap items-center gap-1 border-l border-[#252923]/15 pl-2">
              {GATE_BUTTONS.map(({ gate, targetId }) => (
                <button
                  key={gate}
                  type="button"
                  data-sherpa-target={targetId}
                  className={btnClass(targetId, state.gateType === gate)}
                  onClick={() => onAction({ type: 'select_gate', target: targetId, gate })}
                >
                  {gate}
                </button>
              ))}
            </div>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            data-sherpa-target={DE_TARGET_IDS.toolbarReset}
            className={btnClass(DE_TARGET_IDS.toolbarReset)}
            onClick={() => onAction({ type: 'reset_circuit', target: DE_TARGET_IDS.toolbarReset })}
          >
            Reset circuit
          </button>
          <button
            type="button"
            className="cursor-pointer rounded border border-[#252923]/15 bg-white px-3 py-1.5 text-xs font-medium text-[#252923] hover:bg-[#F4F2EC]"
            onClick={onResetAll}
          >
            Reset lesson
          </button>
        </div>
      </div>

      {/* Main simulator canvas + truth table */}
      <div className="grid min-h-0 flex-1 gap-3 overflow-y-auto p-3 lg:grid-cols-[1.35fr_1fr]">
        {/* Interactive circuit bench */}
        <div className="flex flex-col justify-between rounded-lg border border-[#252923]/10 bg-white p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-sm font-semibold text-[#252923]">
                {isHalfAdder ? 'Half-Adder Circuit (Sum = A XOR B, Carry = A AND B)' : GATE_METADATA[state.gateType].label}
              </h2>
              <p className="text-xs text-[#252923]/70">
                Click the input switches on the left to send 0 (LOW) or 1 (HIGH) into the circuit.
              </p>
            </div>
            <span
              className={[
                'rounded px-2 py-0.5 text-xs font-medium',
                validation.isValid ? 'bg-[#CEDCC5] text-[#252923]' : 'bg-red-100 text-red-800',
              ].join(' ')}
            >
              {validation.isValid ? 'Circuit valid' : `${validation.issues.length} circuit issue(s)`}
            </span>
          </div>

          <div className="my-6 grid items-center gap-4 sm:grid-cols-[1fr_auto_1fr]">
            {/* Inputs */}
            <div className="space-y-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#252923]/65">Inputs</p>
              <button
                type="button"
                data-sherpa-target={DE_TARGET_IDS.switchA}
                aria-pressed={state.inputA === 1}
                onClick={() => onAction({ type: 'toggle_input', target: DE_TARGET_IDS.switchA, input: 'a' })}
                className={[
                  'flex w-full cursor-pointer items-center justify-between rounded-lg border px-4 py-3 text-left transition-colors',
                  state.inputA === 1 ? 'border-[#56764B] bg-[#56764B] text-white' : 'border-[#252923]/20 bg-[#FAF9F5] text-[#252923]',
                  highlightedTarget === DE_TARGET_IDS.switchA ? 'ring-2 ring-[#56764B] ring-offset-2' : '',
                ].join(' ')}
              >
                <span className="text-sm font-semibold">Switch A</span>
                <span className="font-mono text-sm font-bold">{state.inputA === 1 ? '1 · ON' : '0 · OFF'}</span>
              </button>

              {inputCount === 2 ? (
                <button
                  type="button"
                  data-sherpa-target={DE_TARGET_IDS.switchB}
                  aria-pressed={state.inputB === 1}
                  onClick={() => onAction({ type: 'toggle_input', target: DE_TARGET_IDS.switchB, input: 'b' })}
                  className={[
                    'flex w-full cursor-pointer items-center justify-between rounded-lg border px-4 py-3 text-left transition-colors',
                    state.inputB === 1 ? 'border-[#56764B] bg-[#56764B] text-white' : 'border-[#252923]/20 bg-[#FAF9F5] text-[#252923]',
                    highlightedTarget === DE_TARGET_IDS.switchB ? 'ring-2 ring-[#56764B] ring-offset-2' : '',
                  ].join(' ')}
                >
                  <span className="text-sm font-semibold">Switch B</span>
                  <span className="font-mono text-sm font-bold">{state.inputB === 1 ? '1 · ON' : '0 · OFF'}</span>
                </button>
              ) : (
                <p className="rounded-lg border border-dashed border-[#252923]/15 px-3 py-2.5 text-xs text-[#252923]/65">
                  NOT gate takes only 1 input (Switch A).
                </p>
              )}
            </div>

            {/* Gate visual block */}
            <div className="flex flex-col items-center justify-center">
              {isHalfAdder ? (
                <div className="space-y-2 rounded-xl border-2 border-[#252923]/25 bg-[#FAF9F5] px-5 py-4 text-center">
                  <div className="rounded border border-[#252923]/15 bg-white px-3 py-1.5 text-xs font-semibold">
                    XOR → Sum ({halfAdderOut.sum})
                  </div>
                  <div className="rounded border border-[#252923]/15 bg-white px-3 py-1.5 text-xs font-semibold">
                    AND → Carry ({halfAdderOut.carry})
                  </div>
                </div>
              ) : (
                <div className="flex h-28 w-36 flex-col items-center justify-center rounded-xl border-2 border-[#252923]/30 bg-[#FAF9F5] px-4 text-center shadow-xs">
                  <span className="font-mono text-lg font-bold text-[#252923]">{state.gateType}</span>
                  <span className="mt-1 text-[11px] text-[#252923]/70">
                    {inputCount === 1 ? `NOT ${state.inputA}` : `${state.inputA} ${state.gateType} ${state.inputB}`}
                  </span>
                </div>
              )}
            </div>

            {/* Outputs */}
            <div className="space-y-3">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-[#252923]/65">Outputs</p>
              {isHalfAdder ? (
                <>
                  <SignalLed label="Sum (A XOR B)" value={halfAdderOut.sum} />
                  <SignalLed label="Carry (A AND B)" value={halfAdderOut.carry} />
                </>
              ) : (
                <SignalLed label="Output" value={singleOutput} />
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-[#252923]/10 pt-3 text-xs text-[#252923]/75">
            <span>
              Combinations tested: <strong>{state.testedCombinations.length}</strong> / {expectedComboTotal}
            </span>
            {state.lastAction?.message && (
              <span className={state.lastAction.ok ? 'font-medium text-[#56764B]' : 'font-medium text-red-700'}>
                {state.lastAction.message}
              </span>
            )}
          </div>
        </div>

        {/* Truth Table panel */}
        <div className="flex flex-col rounded-lg border border-[#252923]/10 bg-white p-4">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-sm font-semibold text-[#252923]">Truth Table</h2>
            <button
              type="button"
              data-sherpa-target={DE_TARGET_IDS.truthTableGenerate}
              className={btnClass(DE_TARGET_IDS.truthTableGenerate)}
              onClick={() => onAction({ type: 'generate_truth_table', target: DE_TARGET_IDS.truthTableGenerate })}
            >
              Generate truth table
            </button>
          </div>
          <p className="mt-1 text-xs text-[#252923]/70">
            Generate the complete table to verify every input combination at once.
          </p>

          {isHalfAdder && state.halfAdderTruthTable ? (
            <table className="mt-4 w-full border-collapse text-center font-mono text-xs">
              <thead>
                <tr className="border-b border-[#252923]/15 bg-[#FAF9F5] text-[#252923]/75">
                  <th className="py-2">A</th>
                  <th className="py-2">B</th>
                  <th className="py-2">Sum</th>
                  <th className="py-2">Carry</th>
                </tr>
              </thead>
              <tbody>
                {state.halfAdderTruthTable.map((row) => {
                  const active = row.a === state.inputA && row.b === state.inputB
                  return (
                    <tr
                      key={`${row.a}-${row.b}`}
                      className={active ? 'border-b border-[#252923]/10 bg-[#CEDCC5]/45 font-bold' : 'border-b border-[#252923]/10'}
                    >
                      <td className="py-2">{row.a}</td>
                      <td className="py-2">{row.b}</td>
                      <td className="py-2">{row.sum}</td>
                      <td className="py-2">{row.carry}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          ) : !isHalfAdder && state.truthTable ? (
            <table className="mt-4 w-full border-collapse text-center font-mono text-xs">
              <thead>
                <tr className="border-b border-[#252923]/15 bg-[#FAF9F5] text-[#252923]/75">
                  {state.truthTable.inputLabels.map((lbl) => (
                    <th key={lbl} className="py-2">
                      {lbl}
                    </th>
                  ))}
                  <th className="py-2">{state.truthTable.outputLabel}</th>
                </tr>
              </thead>
              <tbody>
                {state.truthTable.rows.map((row) => {
                  const active =
                    row.inputs.length === 1
                      ? row.inputs[0] === state.inputA
                      : row.inputs[0] === state.inputA && row.inputs[1] === state.inputB
                  return (
                    <tr
                      key={row.inputs.join('-')}
                      className={active ? 'border-b border-[#252923]/10 bg-[#CEDCC5]/45 font-bold' : 'border-b border-[#252923]/10'}
                    >
                      {row.inputs.map((bit, i) => (
                        <td key={i} className="py-2">
                          {bit}
                        </td>
                      ))}
                      <td className="py-2">{row.output}</td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          ) : (
            <div className="mt-4 flex flex-1 items-center justify-center rounded-lg border border-dashed border-[#252923]/15 bg-[#FAF9F5] p-6 text-center text-xs text-[#252923]/65">
              Click <strong>Generate truth table</strong> to list all {expectedComboTotal} input combinations.
            </div>
          )}
        </div>
      </div>
    </section>
  )
}
