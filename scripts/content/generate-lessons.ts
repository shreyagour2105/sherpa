/**
 * Generates draft Sherpa lesson JSON from normalized educational sources
 * using the backend Bedrock generator endpoint (or offline fallback),
 * then validates against parseAndCheckLesson before saving.
 */
import { writeFile } from 'node:fs/promises'
import path from 'node:path'
import { parseAndCheckLesson, type SimulatorId } from '@sherpa/shared'

const ROOT = path.resolve(import.meta.dirname, '..', '..')

export async function generateDraftLesson(params: {
  topic: string
  tool: SimulatorId
  outPath: string
  apiBase?: string
}): Promise<void> {
  const apiBase = params.apiBase ?? 'http://localhost:3001'
  const res = await fetch(`${apiBase}/api/lessons/generate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ topic: params.topic, tool: params.tool }),
    signal: AbortSignal.timeout(30_000),
  })
  if (!res.ok) {
    throw new Error(`Generator returned HTTP ${res.status}`)
  }
  const payload = (await res.json()) as { lesson: unknown }
  const checked = parseAndCheckLesson(payload.lesson)
  if (!checked.ok) {
    throw new Error(
      `Generated lesson failed validation:\n${checked.issues.map((i) => `  ${i.path}: ${i.message}`).join('\n')}`,
    )
  }
  await writeFile(path.resolve(ROOT, params.outPath), `${JSON.stringify(checked.lesson, null, 2)}\n`, 'utf8')
}
