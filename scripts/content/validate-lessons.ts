/**
 * Validates every lesson JSON under content/lessons/** against
 * parseAndCheckLesson (Zod schema + simulator capability registry).
 */
import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { parseAndCheckLesson } from '@sherpa/shared'

const ROOT = path.resolve(import.meta.dirname, '..', '..')
const LESSONS_DIR = path.join(ROOT, 'content', 'lessons')

export async function validateAllLessons(): Promise<{ total: number; valid: number; errors: string[] }> {
  const files = (await readdir(LESSONS_DIR, { recursive: true })).filter((f) => f.endsWith('.json')).sort()
  const errors: string[] = []
  let valid = 0

  for (const rel of files) {
    const raw = JSON.parse(await readFile(path.join(LESSONS_DIR, rel), 'utf8')) as unknown
    const result = parseAndCheckLesson(raw)
    if (result.ok) {
      valid++
    } else {
      errors.push(`${rel}: ${result.issues.map((i) => `${i.path}: ${i.message}`).join('; ')}`)
    }
  }

  return { total: files.length, valid, errors }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const summary = await validateAllLessons()
  console.log(`Validated ${summary.valid}/${summary.total} lessons.`)
  if (summary.errors.length > 0) {
    console.error(summary.errors.join('\n'))
    process.exit(1)
  }
}
