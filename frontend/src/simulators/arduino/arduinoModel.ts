import { ARD_T, type FieldMap, type PracticeAction } from '@sherpa/shared'
import { done, type PracticeBase } from '../practice/types'

export interface ArdState extends PracticeBase {
  code: string
  verify: 'none' | 'ok' | 'error'
  messages: { kind: 'ok' | 'error' | 'info'; text: string }[]
  uploaded: string | null
  uploads: number
  serialOpen: boolean
  pot: number
  potMoved: boolean
}

const SKELETON = `void setup() {
  // runs once when the board powers up
}

void loop() {
  // runs over and over, forever
}
`
const BLINK_1000 = `void setup() {
  pinMode(13, OUTPUT);
}

void loop() {
  digitalWrite(13, HIGH);
  delay(1000);
  digitalWrite(13, LOW);
  delay(1000);
}
`

export function initArduino(lessonId: string): ArdState {
  return {
    revision: 0,
    lastAction: null,
    code: lessonId === 'arduino-timing' ? BLINK_1000 : SKELETON,
    verify: 'none',
    messages: [{ kind: 'info', text: 'Practice board · a simulated Arduino Uno. Nothing is sent to real hardware.' }],
    uploaded: null,
    uploads: 0,
    serialOpen: false,
    pot: 512,
    potMoved: false,
  }
}

const strip = (code: string) => code.replace(/\/\*[\s\S]*?\*\//g, '').replace(/\/\/.*$/gm, '')

/** Body text of `void name() { … }`, or null. */
export function bodyOf(code: string, name: string): { start: number; end: number; text: string } | null {
  const m = new RegExp(`void\\s+${name}\\s*\\(\\s*\\)\\s*\\{`).exec(code)
  if (!m) return null
  let depth = 1
  let i = m.index + m[0].length
  const start = i
  while (i < code.length && depth > 0) {
    if (code[i] === '{') depth++
    else if (code[i] === '}') depth--
    i++
  }
  if (depth) return null
  return { start, end: i - 1, text: code.slice(start, i - 1) }
}

const PIN = '(?:13|LED_BUILTIN)'
export function analyse(code: string) {
  const c = strip(code)
  const setup = bodyOf(c, 'setup')?.text ?? ''
  const loop = bodyOf(c, 'loop')?.text ?? ''
  const delays = [...loop.matchAll(/\bdelay\s*\(\s*(\d+)\s*\)/g)].map((m) => Number(m[1]))
  return {
    pinModeOutput: new RegExp(`pinMode\\s*\\(\\s*${PIN}\\s*,\\s*OUTPUT\\s*\\)`).test(setup),
    ledOn: new RegExp(`digitalWrite\\s*\\(\\s*${PIN}\\s*,\\s*HIGH\\s*\\)`).test(loop),
    ledOff: new RegExp(`digitalWrite\\s*\\(\\s*${PIN}\\s*,\\s*LOW\\s*\\)`).test(loop),
    delayCount: delays.length,
    delayMs: delays.length ? Math.min(...delays) : 0,
    firstDelay: delays[0] ?? 0,
    serialBegin: /Serial\.begin\s*\(\s*9600\s*\)/.test(setup),
    analogRead: /analogRead\s*\(\s*A0\s*\)/.test(loop),
    serialPrint: /Serial\.print(ln)?\s*\(/.test(loop),
  }
}

const KNOWN = ['pinMode', 'digitalWrite', 'digitalRead', 'delay', 'analogRead', 'analogWrite', 'millis', 'map', 'tone', 'noTone', 'Serial.begin', 'Serial.println', 'Serial.print']

/** A small "compiler" check with Arduino-IDE-style messages. */
export function check(code: string): { ok: boolean; messages: string[] } {
  const c = strip(code)
  const msgs: string[] = []
  if (!bodyOf(c, 'setup')) msgs.push("undefined reference to `setup' — every sketch needs void setup() { … }")
  if (!bodyOf(c, 'loop')) msgs.push("undefined reference to `loop' — every sketch needs void loop() { … }")
  const opens = (c.match(/\{/g) ?? []).length
  const closes = (c.match(/\}/g) ?? []).length
  if (opens !== closes) msgs.push(opens > closes ? "expected '}' at end of input" : "expected declaration before '}' token")
  const lines = c.split('\n')
  lines.forEach((raw, i) => {
    const t = raw.trim()
    if (!t || /^void\s+\w+\s*\(/.test(t) || /^[{}]$/.test(t)) return
    if (!/[;{}]$/.test(t)) msgs.push(`sketch.ino:${i + 1}:${raw.length + 1}: error: expected ';' before the next line`)
    for (const m of t.matchAll(/([A-Za-z_][\w.]*)\s*\(/g)) {
      const name = m[1]
      if (/^(if|for|while|switch|return|void|int|long|float)$/.test(name)) continue
      if (!KNOWN.includes(name)) {
        const near = KNOWN.find((k) => k.toLowerCase() === name.toLowerCase())
        msgs.push(`sketch.ino:${i + 1}: error: '${name}' was not declared in this scope${near ? `; did you mean '${near}'?` : ''}`)
      }
    }
  })
  return { ok: msgs.length === 0, messages: msgs }
}

const SNIPPETS: Record<string, { fn: 'setup' | 'loop'; text: string }> = {
  [ARD_T.snipPinMode]: { fn: 'setup', text: '  pinMode(13, OUTPUT);' },
  [ARD_T.snipOn]: { fn: 'loop', text: '  digitalWrite(13, HIGH);\n  delay(500);' },
  [ARD_T.snipOff]: { fn: 'loop', text: '  digitalWrite(13, LOW);\n  delay(500);' },
  [ARD_T.snipSerial]: { fn: 'setup', text: '  Serial.begin(9600);' },
  [ARD_T.snipRead]: { fn: 'loop', text: '  int value = analogRead(A0);' },
  [ARD_T.snipPrint]: { fn: 'loop', text: '  Serial.println(value);\n  delay(200);' },
}
export const SNIPPET_TEXT = SNIPPETS

/** Inserts a line at the end of setup() or loop(), dropping the placeholder comment. */
export function insertInto(code: string, fn: 'setup' | 'loop', text: string): string {
  const body = bodyOf(code, fn)
  if (!body) return code
  let inner = code.slice(body.start, body.end).replace(/\n\s*\/\/ (runs once when the board powers up|runs over and over, forever)\s*(?=\n)/, '')
  if (!inner.endsWith('\n')) inner += '\n'
  return code.slice(0, body.start) + inner + text + '\n' + code.slice(body.end)
}

export function reduceArduino(s: ArdState, a: PracticeAction): ArdState {
  const snippet = SNIPPETS[a.target]
  if (snippet) return done(s, a, { code: insertInto(s.code, snippet.fn, snippet.text), verify: 'none' })
  switch (a.target) {
    case ARD_T.editor:
      return a.type === 'set_text' ? done(s, a, { code: (a.value ?? '').slice(0, 5000), verify: 'none' }) : done(s, a, {})
    case ARD_T.verify: {
      const r = check(s.code)
      return done(s, a, {
        verify: r.ok ? 'ok' : 'error',
        messages: r.ok ? [{ kind: 'ok', text: 'Done compiling. Sketch uses 924 bytes (2%) of program storage space.' }] : r.messages.map((text) => ({ kind: 'error' as const, text })),
      }, true)
    }
    case ARD_T.upload: {
      const r = check(s.code)
      if (!r.ok) {
        return done(s, a, { verify: 'error', messages: [...r.messages.map((text) => ({ kind: 'error' as const, text })), { kind: 'info', text: 'Upload stopped: fix the errors above first.' }] }, true)
      }
      return done(s, a, {
        verify: 'ok',
        uploaded: s.code,
        uploads: s.uploads + 1,
        potMoved: false,
        messages: [{ kind: 'ok', text: 'Done compiling.' }, { kind: 'ok', text: 'Done uploading. The board is running your sketch.' }],
      })
    }
    case ARD_T.serialOpen:
      return done(s, a, { serialOpen: !s.serialOpen })
    case ARD_T.pot: {
      const v = Math.max(0, Math.min(1023, Math.round(Number(a.value ?? s.pot)) || 0))
      return done(s, a, { pot: v, potMoved: s.potMoved || (s.uploaded !== null && v !== s.pot) })
    }
    case ARD_T.board:
      return done(s, a, {})
    default:
      return done(s, a, {}, false, 'That control isn’t part of this simulator.')
  }
}

/** What the board does with the uploaded sketch. */
export function boardBehaviour(s: ArdState) {
  if (!s.uploaded) return { blinking: false, steadyOn: false, blinkMs: 0, printing: false }
  const f = analyse(s.uploaded)
  const blinking = f.pinModeOutput && f.ledOn && f.ledOff && f.delayCount >= 2
  return {
    blinking,
    steadyOn: f.pinModeOutput && f.ledOn && !blinking,
    blinkMs: blinking ? f.firstDelay : 0,
    printing: f.serialBegin && f.analogRead && f.serialPrint,
  }
}

export function arduinoFields(s: ArdState): FieldMap {
  const f = analyse(s.code)
  const b = boardBehaviour(s)
  return {
    'code.pinModeOutput': f.pinModeOutput,
    'code.ledOn': f.ledOn,
    'code.ledOff': f.ledOff,
    'code.delayCount': f.delayCount,
    'code.delayMs': f.delayMs,
    'code.serialBegin': f.serialBegin,
    'code.analogRead': f.analogRead,
    'code.serialPrint': f.serialPrint,
    'verify.status': s.verify,
    'upload.done': s.uploaded !== null && s.uploaded === s.code,
    'upload.count': s.uploads,
    'board.blinking': b.blinking,
    'board.blinkMs': b.blinkMs,
    'serial.open': s.serialOpen,
    'serial.lines': s.serialOpen && b.printing ? 1 : 0,
    'pot.value': s.pot,
    'pot.moved': s.potMoved,
  }
}
