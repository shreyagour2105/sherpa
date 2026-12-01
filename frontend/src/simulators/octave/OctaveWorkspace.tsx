import { OCTAVE_TARGET_IDS, type OctaveAction, type OctaveState, type OctaveValue } from '@sherpa/shared'
import { Play, RotateCcw, Terminal, FileCode2, Table2, Grid3X3, LineChart } from 'lucide-react'
import { useMemo, useState, type KeyboardEvent, type MouseEvent } from 'react'
import { formatOctaveValue } from './octaveInterpreter'

interface OctaveWorkspaceProps {
  state: OctaveState
  onAction: (action: OctaveAction) => void
  onResetAll: () => void
  highlightedTarget?: string | null
  devMode?: boolean
}

function formatDims(val: OctaveValue): string {
  if (val.kind === 'scalar') return '1×1'
  return `${val.rows}×${val.cols}`
}

function classifyKind(val: OctaveValue): string {
  if (val.kind === 'scalar') return 'scalar'
  if (val.rows === 1 && val.cols === 1) return 'scalar'
  if (val.rows === 1 || val.cols === 1) return 'vector'
  return 'matrix'
}

function formatPreview(val: OctaveValue): string {
  if (val.kind === 'scalar') {
    const v = Math.abs(val.value) < 1e-12 ? 0 : val.value
    return Number.isInteger(v) ? String(v) : Number(v.toPrecision(5)).toString()
  }
  const flat = val.data.flat().slice(0, 4).map((n) => (Number.isInteger(n) ? String(n) : Number(n.toPrecision(3)).toString()))
  return `[${flat.join(', ')}${val.rows * val.cols > 4 ? ', …' : ''}]`
}

function formatCell(n: number): string {
  if (!Number.isFinite(n)) return String(n)
  const v = Math.abs(n) < 1e-12 ? 0 : n
  if (Number.isInteger(v)) return String(v)
  return Number(v.toPrecision(5)).toString()
}

export function OctaveWorkspace({
  state,
  onAction,
  onResetAll,
  highlightedTarget,
  devMode = false,
}: OctaveWorkspaceProps) {
  const [command, setCommand] = useState('')
  const [historyCursor, setHistoryCursor] = useState<number | null>(null)
  const [script, setScript] = useState('')
  const [selectedVar, setSelectedVar] = useState<string | null>(null)
  const [hoverIdx, setHoverIdx] = useState<number | null>(null)

  const highlightRing = (targetId: string) =>
    highlightedTarget === targetId ? 'ring-2 ring-[#56764b] ring-offset-1' : ''

  const runCommand = (target: string) => {
    const trimmed = command.trim()
    if (!trimmed) return
    onAction({ type: 'eval_command', target, command: trimmed })
    setCommand('')
    setHistoryCursor(null)
  }

  const handleCommandKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      runCommand(OCTAVE_TARGET_IDS.commandInput)
      return
    }
    const cmdHistory = state.history.map((h) => h.command).filter((c) => c !== '[script]')
    if (cmdHistory.length === 0) return
    if (e.key === 'ArrowUp') {
      e.preventDefault()
      const nextIdx = historyCursor === null ? cmdHistory.length - 1 : Math.max(0, historyCursor - 1)
      setHistoryCursor(nextIdx)
      setCommand(cmdHistory[nextIdx])
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      if (historyCursor === null) return
      if (historyCursor >= cmdHistory.length - 1) {
        setHistoryCursor(null)
        setCommand('')
      } else {
        const nextIdx = historyCursor + 1
        setHistoryCursor(nextIdx)
        setCommand(cmdHistory[nextIdx])
      }
    }
  }

  const runScript = () => {
    if (!script.trim()) return
    onAction({ type: 'run_script', target: OCTAVE_TARGET_IDS.scriptRun, script })
  }

  const varEntries = useMemo(() => Object.entries(state.variables), [state.variables])

  const inspectedValue: { name: string; val: OctaveValue } | null = useMemo(() => {
    if (selectedVar && Object.prototype.hasOwnProperty.call(state.variables, selectedVar)) {
      return { name: selectedVar, val: state.variables[selectedVar] }
    }
    if (state.lastResult) {
      return { name: 'lastResult', val: state.lastResult }
    }
    return null
  }, [selectedVar, state.variables, state.lastResult])

  // SVG plot geometry
  const plotGeom = useMemo(() => {
    const W = 480
    const H = 260
    const pad = { top: 28, right: 20, bottom: 42, left: 52 }
    const innerW = W - pad.left - pad.right
    const innerH = H - pad.top - pad.bottom

    if (!state.plot || state.plot.x.length === 0) {
      return { W, H, pad, innerW, innerH, points: [], xTicks: [], yTicks: [], xMin: 0, xMax: 1, yMin: 0, yMax: 1 }
    }

    const xs = state.plot.x
    const ys = state.plot.y
    let xMin = Math.min(...xs)
    let xMax = Math.max(...xs)
    let yMin = Math.min(...ys)
    let yMax = Math.max(...ys)

    if (xMin === xMax) {
      xMin -= 1
      xMax += 1
    }
    if (yMin === yMax) {
      yMin -= 1
      yMax += 1
    } else {
      const yPad = (yMax - yMin) * 0.08
      yMin -= yPad
      yMax += yPad
    }

    const mapX = (x: number) => pad.left + ((x - xMin) / (xMax - xMin)) * innerW
    const mapY = (y: number) => pad.top + innerH - ((y - yMin) / (yMax - yMin)) * innerH

    const points = xs.map((x, idx) => ({
      x,
      y: ys[idx],
      px: mapX(x),
      py: mapY(ys[idx]),
    }))

    const xTicks = Array.from({ length: 5 }, (_, i) => {
      const val = xMin + ((xMax - xMin) * i) / 4
      return { val, pos: mapX(val) }
    })
    const yTicks = Array.from({ length: 5 }, (_, i) => {
      const val = yMin + ((yMax - yMin) * i) / 4
      return { val, pos: mapY(val) }
    })

    return { W, H, pad, innerW, innerH, points, xTicks, yTicks, xMin, xMax, yMin, yMax }
  }, [state.plot])

  const handlePlotMouseMove = (e: MouseEvent<SVGSVGElement>) => {
    if (plotGeom.points.length === 0) return
    const rect = e.currentTarget.getBoundingClientRect()
    const svgX = ((e.clientX - rect.left) / rect.width) * plotGeom.W
    let bestIdx = 0
    let bestDist = Infinity
    plotGeom.points.forEach((pt, idx) => {
      const d = Math.abs(pt.px - svgX)
      if (d < bestDist) {
        bestDist = d
        bestIdx = idx
      }
    })
    setHoverIdx(bestIdx)
  }

  const hoveredPoint = hoverIdx !== null && plotGeom.points[hoverIdx] ? plotGeom.points[hoverIdx] : null

  return (
    <section
      aria-label="Octave Numerical Computing Simulator"
      className="flex flex-col flex-1 min-h-0 bg-[#F4F2EC] text-[#252923] border border-black/10 rounded-lg overflow-hidden"
    >
      {/* Top header */}
      <header className="flex flex-wrap items-center justify-between gap-2 px-3 py-2 bg-white border-b border-black/10">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center px-2 py-0.5 text-[11px] font-semibold rounded bg-[#CEDCC5] text-[#252923]">
            octave-sim
          </span>
          <span className="text-xs text-[#252923]/75 font-medium">
            Octave-inspired educational environment (limited MATLAB-compatible syntax subset)
          </span>
        </div>
        <button
          type="button"
          onClick={onResetAll}
          className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium rounded border border-black/15 bg-white text-[#252923] hover:bg-[#F4F2EC] cursor-pointer"
        >
          <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Reset</span>
        </button>
      </header>

      {/* Main 2-column workspace */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-2.5 p-2.5 overflow-y-auto">
        {/* Left column: Command Window + Script Editor */}
        <div className="lg:col-span-6 flex flex-col gap-2.5 min-h-0">
          {/* Command Window */}
          <div className="flex flex-col flex-1 min-h-[240px] bg-white border border-black/10 rounded-md overflow-hidden">
            <div className="flex items-center justify-between px-3 py-1.5 border-b border-black/10 bg-[#F4F2EC]/60">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#252923]">
                <Terminal className="w-3.5 h-3.5 text-[#56764B]" aria-hidden="true" />
                <span>Command Window</span>
              </div>
              <span className="text-[11px] text-[#252923]/75">Up/Down for history</span>
            </div>

            <div className="flex-1 min-h-[140px] max-h-[260px] overflow-y-auto p-3 font-mono text-xs space-y-2 bg-[#FAF9F5]">
              {state.history.length === 0 ? (
                <p className="text-[#252923]/75 italic">
                  Type an expression or assignment below, e.g. <code>x = [1 2 3]</code> or <code>2 + 3 * 4</code>.
                </p>
              ) : (
                state.history.map((entry, idx) => (
                  <div key={idx} className="space-y-0.5">
                    <div className="text-[#252923] font-semibold">
                      <span className="text-[#56764B] mr-1.5">&gt;&gt;</span>
                      {entry.command}
                    </div>
                    {entry.output && (
                      <pre
                        className={`whitespace-pre-wrap pl-5 ${
                          entry.ok ? 'text-[#252923]/85' : 'text-red-700'
                        }`}
                      >
                        {entry.output}
                      </pre>
                    )}
                  </div>
                ))
              )}
            </div>

            <div className="flex items-center gap-2 p-2 border-t border-black/10 bg-white">
              <span className="font-mono text-xs font-bold text-[#56764B] pl-1">&gt;&gt;</span>
              <input
                type="text"
                value={command}
                onChange={(e) => setCommand(e.target.value)}
                onKeyDown={handleCommandKeyDown}
                data-sherpa-target={OCTAVE_TARGET_IDS.commandInput}
                aria-label="Octave command input"
                placeholder="Enter Octave command (e.g. A = [1 2; 3 4])"
                className={`flex-1 min-w-0 px-2.5 py-1.5 text-xs font-mono bg-[#F4F2EC]/60 border border-black/15 rounded focus:outline-none focus:border-[#56764B] ${highlightRing(
                  OCTAVE_TARGET_IDS.commandInput,
                )}`}
              />
              <button
                type="button"
                data-sherpa-target={OCTAVE_TARGET_IDS.commandRun}
                onClick={() => runCommand(OCTAVE_TARGET_IDS.commandRun)}
                className={`inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium rounded bg-[#56764B] text-white hover:bg-[#49653f] cursor-pointer ${highlightRing(
                  OCTAVE_TARGET_IDS.commandRun,
                )}`}
              >
                <Play className="w-3 h-3" aria-hidden="true" />
                <span>Run</span>
              </button>
            </div>
          </div>

          {/* Script Editor */}
          <div className="flex flex-col bg-white border border-black/10 rounded-md overflow-hidden">
            <div className="flex items-center justify-between px-3 py-1.5 border-b border-black/10 bg-[#F4F2EC]/60">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#252923]">
                <FileCode2 className="w-3.5 h-3.5 text-[#56764B]" aria-hidden="true" />
                <span>Script Editor (.m)</span>
              </div>
              <button
                type="button"
                data-sherpa-target={OCTAVE_TARGET_IDS.scriptRun}
                onClick={runScript}
                className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded bg-[#56764B] text-white hover:bg-[#49653f] cursor-pointer ${highlightRing(
                  OCTAVE_TARGET_IDS.scriptRun,
                )}`}
              >
                <Play className="w-3 h-3" aria-hidden="true" />
                <span>Run script</span>
              </button>
            </div>
            <textarea
              value={script}
              onChange={(e) => setScript(e.target.value)}
              data-sherpa-target={OCTAVE_TARGET_IDS.scriptInput}
              aria-label="Octave script editor"
              rows={5}
              placeholder={'% Multi-line script\nt = linspace(0, 2*pi, 50);\ny = sin(t);\nplot(t, y)'}
              className={`w-full p-2.5 text-xs font-mono bg-[#FAF9F5] text-[#252923] resize-y focus:outline-none ${highlightRing(
                OCTAVE_TARGET_IDS.scriptInput,
              )}`}
            />
          </div>
        </div>

        {/* Right column: Workspace + Matrix Inspector + Plot */}
        <div className="lg:col-span-6 flex flex-col gap-2.5 min-h-0">
          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {/* Workspace Variable Table */}
            <div
              data-sherpa-target={OCTAVE_TARGET_IDS.workspacePanel}
              className={`flex flex-col bg-white border border-black/10 rounded-md overflow-hidden ${highlightRing(
                OCTAVE_TARGET_IDS.workspacePanel,
              )}`}
            >
              <div className="flex items-center justify-between px-3 py-1.5 border-b border-black/10 bg-[#F4F2EC]/60">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#252923]">
                  <Table2 className="w-3.5 h-3.5 text-[#56764B]" aria-hidden="true" />
                  <span>Workspace</span>
                </div>
                <span className="text-[11px] text-[#252923]/75">{varEntries.length} vars</span>
              </div>
              <div className="max-h-[170px] overflow-y-auto">
                {varEntries.length === 0 ? (
                  <p className="p-3 text-xs text-[#252923]/75 italic">No variables defined yet.</p>
                ) : (
                  <table className="w-full text-xs text-left border-collapse">
                    <thead className="bg-[#FAF9F5] text-[11px] text-[#252923]/70 border-b border-black/10">
                      <tr>
                        <th className="py-1 px-2 font-medium">Name</th>
                        <th className="py-1 px-2 font-medium">Size</th>
                        <th className="py-1 px-2 font-medium">Value</th>
                      </tr>
                    </thead>
                    <tbody>
                      {varEntries.map(([name, val]) => {
                        const isSel = selectedVar === name
                        return (
                          <tr
                            key={name}
                            onClick={() => setSelectedVar(name)}
                            className={`border-b border-black/5 cursor-pointer transition-colors ${
                              isSel ? 'bg-[#CEDCC5]/45' : 'hover:bg-[#F4F2EC]/70'
                            }`}
                          >
                            <td className="py-1 px-2 font-mono font-semibold text-[#252923]">{name}</td>
                            <td className="py-1 px-2 font-mono text-[#252923]/70">
                              {formatDims(val)} <span className="text-[10px]">({classifyKind(val)})</span>
                            </td>
                            <td className="py-1 px-2 font-mono text-[#252923]/80 truncate max-w-[110px]">
                              {formatPreview(val)}
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                )}
              </div>
            </div>

            {/* Matrix Inspector */}
            <div
              data-sherpa-target={OCTAVE_TARGET_IDS.matrixPanel}
              className={`flex flex-col bg-white border border-black/10 rounded-md overflow-hidden ${highlightRing(
                OCTAVE_TARGET_IDS.matrixPanel,
              )}`}
            >
              <div className="flex items-center justify-between px-3 py-1.5 border-b border-black/10 bg-[#F4F2EC]/60">
                <div className="flex items-center gap-1.5 text-xs font-semibold text-[#252923]">
                  <Grid3X3 className="w-3.5 h-3.5 text-[#56764B]" aria-hidden="true" />
                  <span>Matrix Inspector</span>
                </div>
                {inspectedValue && (
                  <span className="text-[11px] font-mono text-[#56764B] font-semibold">
                    {inspectedValue.name} ({formatDims(inspectedValue.val)})
                  </span>
                )}
              </div>
              <div className="p-2.5 max-h-[170px] overflow-auto bg-[#FAF9F5]">
                {!inspectedValue ? (
                  <p className="text-xs text-[#252923]/75 italic">Select a variable or run a command to inspect.</p>
                ) : inspectedValue.val.kind === 'scalar' ? (
                  <div className="font-mono text-sm font-semibold text-[#252923] p-2 bg-white border border-black/10 rounded">
                    {formatOctaveValue(inspectedValue.val)}
                  </div>
                ) : (
                  <table className="text-[11px] font-mono border-collapse">
                    <thead>
                      <tr>
                        <th className="p-1 text-[#252923]/75 font-normal" />
                        {Array.from({ length: Math.min(inspectedValue.val.cols, 12) }, (_, c) => (
                          <th key={c} className="px-2 py-0.5 text-[#252923]/75 font-medium text-center">
                            {c + 1}
                          </th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {inspectedValue.val.data.slice(0, 12).map((row, r) => (
                        <tr key={r}>
                          <td className="px-1.5 py-0.5 text-[#252923]/75 font-medium text-right">{r + 1}</td>
                          {row.slice(0, 12).map((cell, c) => (
                            <td
                              key={c}
                              className="px-2 py-0.5 bg-white border border-black/10 text-right text-[#252923]"
                            >
                              {formatCell(cell)}
                            </td>
                          ))}
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>
          </div>

          {/* Interactive SVG Plotter */}
          <div
            data-sherpa-target={OCTAVE_TARGET_IDS.plotPanel}
            className={`flex flex-col flex-1 min-h-[250px] bg-white border border-black/10 rounded-md overflow-hidden ${highlightRing(
              OCTAVE_TARGET_IDS.plotPanel,
            )}`}
          >
            <div className="flex items-center justify-between px-3 py-1.5 border-b border-black/10 bg-[#F4F2EC]/60">
              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#252923]">
                <LineChart className="w-3.5 h-3.5 text-[#56764B]" aria-hidden="true" />
                <span>Figure 1</span>
              </div>
              {hoveredPoint ? (
                <span className="text-[11px] font-mono text-[#56764B] font-semibold">
                  x={formatCell(hoveredPoint.x)}, y={formatCell(hoveredPoint.y)}
                </span>
              ) : (
                state.plot && (
                  <span className="text-[11px] text-[#252923]/75">{state.plot.x.length} points (hover to inspect)</span>
                )
              )}
            </div>

            <div className="flex-1 flex items-center justify-center p-2 bg-[#FAF9F5]">
              {!state.plot || state.plot.x.length === 0 ? (
                <p className="text-xs text-[#252923]/75 italic">
                  Run <code>plot(x, y)</code> to render a 2D waveform or line chart.
                </p>
              ) : (
                <svg
                  viewBox={`0 0 ${plotGeom.W} ${plotGeom.H}`}
                  className="w-full h-full max-h-[260px] select-none"
                  onMouseMove={handlePlotMouseMove}
                  onMouseLeave={() => setHoverIdx(null)}
                  role="img"
                  aria-label={state.plot.title || 'Octave 2D plot'}
                >
                  {/* Title */}
                  {state.plot.title && (
                    <text
                      x={plotGeom.pad.left + plotGeom.innerW / 2}
                      y={16}
                      textAnchor="middle"
                      className="fill-[#252923] text-[12px] font-semibold"
                    >
                      {state.plot.title}
                    </text>
                  )}

                  {/* Gridlines and ticks */}
                  {plotGeom.xTicks.map((t, i) => (
                    <g key={`xt-${i}`}>
                      <line
                        x1={t.pos}
                        y1={plotGeom.pad.top}
                        x2={t.pos}
                        y2={plotGeom.pad.top + plotGeom.innerH}
                        stroke="#252923"
                        strokeOpacity={0.08}
                      />
                      <text
                        x={t.pos}
                        y={plotGeom.pad.top + plotGeom.innerH + 14}
                        textAnchor="middle"
                        className="fill-[#252923]/70 text-[10px] font-mono"
                      >
                        {formatCell(t.val)}
                      </text>
                    </g>
                  ))}
                  {plotGeom.yTicks.map((t, i) => (
                    <g key={`yt-${i}`}>
                      <line
                        x1={plotGeom.pad.left}
                        y1={t.pos}
                        x2={plotGeom.pad.left + plotGeom.innerW}
                        y2={t.pos}
                        stroke="#252923"
                        strokeOpacity={0.08}
                      />
                      <text
                        x={plotGeom.pad.left - 6}
                        y={t.pos + 3}
                        textAnchor="end"
                        className="fill-[#252923]/70 text-[10px] font-mono"
                      >
                        {formatCell(t.val)}
                      </text>
                    </g>
                  ))}

                  {/* Axes */}
                  <rect
                    x={plotGeom.pad.left}
                    y={plotGeom.pad.top}
                    width={plotGeom.innerW}
                    height={plotGeom.innerH}
                    fill="none"
                    stroke="#252923"
                    strokeOpacity={0.35}
                  />

                  {/* Polyline */}
                  <polyline
                    fill="none"
                    stroke="#56764B"
                    strokeWidth={2}
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    points={plotGeom.points.map((p) => `${p.px},${p.py}`).join(' ')}
                  />

                  {/* Point markers when <= 60 points */}
                  {plotGeom.points.length <= 60 &&
                    plotGeom.points.map((pt, idx) => (
                      <circle key={idx} cx={pt.px} cy={pt.py} r={2.4} fill="#56764B" />
                    ))}

                  {/* Hover crosshair */}
                  {hoveredPoint && (
                    <g>
                      <line
                        x1={hoveredPoint.px}
                        y1={plotGeom.pad.top}
                        x2={hoveredPoint.px}
                        y2={plotGeom.pad.top + plotGeom.innerH}
                        stroke="#56764B"
                        strokeDasharray="3 3"
                        strokeOpacity={0.6}
                      />
                      <circle
                        cx={hoveredPoint.px}
                        cy={hoveredPoint.py}
                        r={4.5}
                        fill="#CEDCC5"
                        stroke="#252923"
                        strokeWidth={1.5}
                      />
                    </g>
                  )}

                  {/* Axis labels */}
                  {state.plot.xlabel && (
                    <text
                      x={plotGeom.pad.left + plotGeom.innerW / 2}
                      y={plotGeom.H - 6}
                      textAnchor="middle"
                      className="fill-[#252923] text-[11px] font-medium"
                    >
                      {state.plot.xlabel}
                    </text>
                  )}
                  {state.plot.ylabel && (
                    <text
                      x={14}
                      y={plotGeom.pad.top + plotGeom.innerH / 2}
                      textAnchor="middle"
                      transform={`rotate(-90 14 ${plotGeom.pad.top + plotGeom.innerH / 2})`}
                      className="fill-[#252923] text-[11px] font-medium"
                    >
                      {state.plot.ylabel}
                    </text>
                  )}
                </svg>
              )}
            </div>
          </div>
        </div>
      </div>

      {(devMode || state.lastError) && (
        <footer className="px-3 py-1 border-t border-black/10 bg-white flex items-center justify-between text-xs">
          {devMode ? (
            <span className="font-mono text-[11px] text-[#252923]/75">
              cmds={state.history.length} vars={varEntries.length} rev={state.revision}
            </span>
          ) : (
            <span />
          )}
          {state.lastError && <span className="text-red-700 font-medium">{state.lastError}</span>}
        </footer>
      )}
    </section>
  )
}
