export interface TermLine {
  kind: 'in' | 'out' | 'err' | 'info'
  text: string
}

export interface TermState {
  lines: TermLine[]
  draft: string
  history: string[]
}

const MAX_LINES = 400

export function newTerm(intro: string[] = []): TermState {
  return { lines: intro.map((text) => ({ kind: 'info', text })), draft: '', history: [] }
}

/** Appends the echoed command and its output; `clear` wipes the scrollback. */
export function appendRun(term: TermState, prompt: string, command: string, out: TermLine[], clear = false): TermState {
  const lines = clear ? [] : [...term.lines, { kind: 'in' as const, text: `${prompt}${command}` }, ...out]
  return {
    lines: lines.slice(-MAX_LINES),
    draft: '',
    history: command.trim() ? [...term.history, command].slice(-100) : term.history,
  }
}

export const out = (text: string): TermLine => ({ kind: 'out', text })
export const err = (text: string): TermLine => ({ kind: 'err', text })
export const info = (text: string): TermLine => ({ kind: 'info', text })
export const outs = (text: string): TermLine[] => text.split('\n').map(out)

/**
 * Splits a command line into words, honouring single and double quotes.
 * Returns null when a quote is left open.
 */
export function splitWords(line: string): string[] | null {
  const words: string[] = []
  let cur = ''
  let quote: '"' | "'" | null = null
  let has = false
  for (const ch of line) {
    if (quote) {
      if (ch === quote) quote = null
      else cur += ch
    } else if (ch === '"' || ch === "'") {
      quote = ch
      has = true
    } else if (/\s/.test(ch)) {
      if (has || cur) words.push(cur)
      cur = ''
      has = false
    } else {
      cur += ch
    }
  }
  if (quote) return null
  if (has || cur) words.push(cur)
  return words
}
