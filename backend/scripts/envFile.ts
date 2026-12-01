import { existsSync, readFileSync, writeFileSync } from 'node:fs'

/**
 * Updates KEY=value lines in a .env file without touching anything else.
 * Missing keys are appended. Comments and unrelated lines are preserved.
 */
export function upsertEnv(file: string, values: Record<string, string>, templateFile?: string): void {
  let text = existsSync(file) ? readFileSync(file, 'utf8') : ''
  if (!text.trim() && templateFile && existsSync(templateFile)) text = readFileSync(templateFile, 'utf8')
  const lines = text.replace(/(\r?\n)+$/, '').split(/\r?\n/)
  const done = new Set<string>()
  for (let i = 0; i < lines.length; i++) {
    const m = lines[i]!.match(/^\s*#?\s*([A-Z0-9_]+)\s*=/)
    if (!m) continue
    const key = m[1]!
    if (key in values && !done.has(key)) {
      lines[i] = `${key}=${values[key]}`
      done.add(key)
    }
  }
  for (const [k, v] of Object.entries(values)) if (!done.has(k)) lines.push(`${k}=${v}`)
  writeFileSync(file, `${lines.join('\n').replace(/\n+$/, '')}\n`)
}

/** Reads KEY=value pairs (no expansion, no quotes handling beyond trimming). */
export function readEnv(file: string): Record<string, string> {
  if (!existsSync(file)) return {}
  const out: Record<string, string> = {}
  for (const line of readFileSync(file, 'utf8').split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/)
    if (m) out[m[1]!] = m[2]!.replace(/^["']|["']$/g, '')
  }
  return out
}
