import { ARD_T } from '@sherpa/shared'
import { useEffect, useState } from 'react'
import { CodeEditor } from '../practice/CodeEditor'
import { btn, primary, ring } from '../practice/styles'
import type { PracticeViewProps } from '../practice/types'
import { SimFrame } from '../practice/ui'
import { boardBehaviour, type ArdState } from './arduinoModel'

const SNIPS: { target: string; label: string; where: string }[] = [
  { target: ARD_T.snipPinMode, label: 'pinMode(13, OUTPUT);', where: 'setup' },
  { target: ARD_T.snipOn, label: 'digitalWrite(13, HIGH); delay(500);', where: 'loop' },
  { target: ARD_T.snipOff, label: 'digitalWrite(13, LOW); delay(500);', where: 'loop' },
  { target: ARD_T.snipSerial, label: 'Serial.begin(9600);', where: 'setup' },
  { target: ARD_T.snipRead, label: 'int value = analogRead(A0);', where: 'loop' },
  { target: ARD_T.snipPrint, label: 'Serial.println(value); delay(200);', where: 'loop' },
]

function useBlink(ms: number) {
  const [on, setOn] = useState(false)
  useEffect(() => {
    if (!ms) return
    const t = window.setInterval(() => setOn((v) => !v), Math.max(60, ms))
    return () => window.clearInterval(t)
  }, [ms])
  return ms ? on : false
}

function useSerial(active: boolean, pot: number) {
  const [lines, setLines] = useState<number[]>([])
  useEffect(() => {
    if (!active) return
    const t = window.setInterval(() => setLines((l) => [...l.slice(-40), Math.max(0, Math.min(1023, pot + Math.round(Math.random() * 4 - 2)))]), 400)
    return () => window.clearInterval(t)
  }, [active, pot])
  return active ? lines : []
}

export function ArduinoView({ state, onAction, highlightedTarget }: PracticeViewProps<ArdState>) {
  const hl = (id: string) => ring(highlightedTarget === id)
  const b = boardBehaviour(state)
  const lit = useBlink(b.blinkMs)
  const ledOn = b.steadyOn || lit
  const serial = useSerial(state.serialOpen && b.printing, state.pot)
  const stale = state.uploaded !== null && state.uploaded !== state.code
  return (
    <SimFrame
      title="sketch.ino — Arduino Uno (practice)"
      note="simulated board: nothing is sent to real hardware"
      toolbar={
        <div className="flex items-center gap-1.5">
          <button type="button" data-sherpa-target={ARD_T.verify} onClick={() => onAction({ type: 'click', target: ARD_T.verify })} className={`${btn} ${hl(ARD_T.verify)}`}>
            ✓ Verify
          </button>
          <button type="button" data-sherpa-target={ARD_T.upload} onClick={() => onAction({ type: 'click', target: ARD_T.upload })} className={`${primary} ${hl(ARD_T.upload)}`}>
            → Upload
          </button>
        </div>
      }
    >
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="flex shrink-0 flex-wrap items-center gap-1.5 border-b border-[#252923]/10 bg-[#FAF9F5] px-3 py-1.5">
          <span className="text-[11px] text-[#252923]/75">Insert:</span>
          {SNIPS.map((s) => (
            <button
              key={s.target}
              type="button"
              data-sherpa-target={s.target}
              title={`Adds this line at the end of ${s.where}()`}
              onClick={() => onAction({ type: 'click', target: s.target })}
              className={`cursor-pointer rounded border border-[#252923]/15 bg-white px-1.5 py-0.5 font-mono text-[11px] hover:bg-[#F4F2EC] ${hl(s.target)}`}
            >
              {s.label}
            </button>
          ))}
        </div>
        <div className="flex min-h-0 flex-[3] flex-col">
          <CodeEditor value={state.code} target={ARD_T.editor} label="Sketch source code" onAction={onAction} highlighted={highlightedTarget === ARD_T.editor} />
        </div>
        <div data-sherpa-reveal="output" className="flex min-h-0 flex-1 flex-col border-t border-[#252923]/10 bg-[#1f231e] font-mono text-[12px]">
          <p className="shrink-0 px-3 pt-1.5 text-[10px] tracking-wide text-[#9aa394] uppercase">Output</p>
          <div className="min-h-0 flex-1 overflow-auto px-3 pb-2" role="log" aria-label="Compiler output">
            {state.messages.map((m, i) => (
              <p key={i} className={m.kind === 'error' ? 'text-[#f0a58f]' : m.kind === 'ok' ? 'text-[#cfd8c7]' : 'text-[#9aa394]'}>
                {m.text}
              </p>
            ))}
          </div>
        </div>
      </div>
      <div className="flex w-72 shrink-0 flex-col border-l border-[#252923]/10 lg:w-80">
        <div data-sherpa-target={ARD_T.board} data-sherpa-reveal="board" className="shrink-0 border-b border-[#252923]/10 p-3">
          <svg viewBox="0 0 260 150" className="w-full" role="img" aria-label={`Practice board. LED on pin 13 is ${ledOn ? 'on' : 'off'}${b.blinking ? `, blinking every ${b.blinkMs} ms` : ''}.`}>
            <rect x="4" y="8" width="252" height="134" rx="8" fill="#2a6f86" />
            <rect x="18" y="20" width="60" height="22" rx="2" fill="#c9cdd1" />
            <rect x="150" y="54" width="70" height="44" rx="3" fill="#1d2b33" />
            <text x="185" y="80" fontSize="9" textAnchor="middle" fill="#cfe3ea">ATmega328P</text>
            {Array.from({ length: 14 }, (_, i) => (
              <rect key={i} x={100 + i * 10} y="14" width="6" height="8" fill="#1d2b33" />
            ))}
            <text x="226" y="34" fontSize="8" fill="#e6f1f4">13</text>
            <circle cx="92" cy="62" r="7" fill={ledOn ? '#ffb347' : '#6b4a2a'} stroke="#1d2b33" />
            {ledOn && <circle cx="92" cy="62" r="13" fill="#ffb347" opacity=".35" />}
            <text x="92" y="84" fontSize="8" textAnchor="middle" fill="#e6f1f4">L (pin 13)</text>
            <text x="30" y="128" fontSize="8" fill="#e6f1f4">A0 ← knob</text>
            <text x="130" y="128" fontSize="9" fill="#e6f1f4">{state.uploaded ? (stale ? 'running an older upload' : 'running your sketch') : 'no sketch uploaded'}</text>
          </svg>
          <p className="mt-1 text-[11px] text-[#252923]/80">{b.blinking ? `LED blinking: ${b.blinkMs} ms on, ${b.blinkMs} ms off.` : b.steadyOn ? 'LED on (it never turns off).' : 'LED off.'}</p>
          <label className={`mt-2 block text-[11px] ${hl(ARD_T.pot)}`}>
            <span className="font-medium">Potentiometer on A0: {state.pot}</span>
            <input
              type="range"
              min={0}
              max={1023}
              value={state.pot}
              data-sherpa-target={ARD_T.pot}
              onChange={(e) => onAction({ type: 'set_text', target: ARD_T.pot, value: e.target.value })}
              className="mt-1 w-full accent-[#2f6b3a]"
            />
          </label>
        </div>
        <div className="flex min-h-0 flex-1 flex-col">
          <div className="flex shrink-0 items-center justify-between border-b border-[#252923]/10 px-3 py-1.5">
            <h2 className="text-[11px] font-semibold tracking-wide text-[#252923]/75 uppercase">Serial Monitor · 9600 baud</h2>
            <button type="button" data-sherpa-target={ARD_T.serialOpen} aria-pressed={state.serialOpen} onClick={() => onAction({ type: 'click', target: ARD_T.serialOpen })} className={`${btn} ${hl(ARD_T.serialOpen)}`}>
              {state.serialOpen ? 'Close' : 'Open'}
            </button>
          </div>
          <div data-sherpa-reveal="serial" className="min-h-0 flex-1 overflow-auto bg-[#FBFAF6] px-3 py-1 font-mono text-[12px]" role="log" aria-label="Serial Monitor">
            {!state.serialOpen ? (
              <p className="text-[#252923]/75">Closed.</p>
            ) : !b.printing ? (
              <p className="text-[#252923]/75">Open — waiting for the board to print something.</p>
            ) : (
              serial.slice(-14).map((v, i) => <p key={i}>{v}</p>)
            )}
          </div>
        </div>
      </div>
    </SimFrame>
  )
}
