import { parseAndCheckLesson, type Lesson } from '@sherpa/shared'

/**
 * Reviewed lessons are static JSON in content/lessons (owned by Members 1 and 3).
 * Each one passes the same gate the backend uses before it can be played.
 */
const modules = import.meta.glob<unknown>('../../../../content/lessons/**/*.json', { eager: true, import: 'default' })

const reviewed = new Map<string, Lesson>()
for (const raw of Object.values(modules)) {
  const checked = parseAndCheckLesson(raw)
  if (checked.ok) reviewed.set(checked.lesson.id, checked.lesson)
}

export const REVIEWED_LESSON_IDS: readonly string[] = [...reviewed.keys()]
export const REVIEWED_LESSONS: readonly Lesson[] = [...reviewed.values()]

const GENERATED_PREFIX = 'sherpa.generated.'

export interface GeneratedLessonRecord {
  lesson: Lesson
  source: 'live' | 'fallback'
  model?: string
  createdAt: string
}

function session(): Storage | null {
  try {
    return typeof window !== 'undefined' ? window.sessionStorage : null
  } catch {
    return null
  }
}

/** Keeps a generated lesson for this browser tab so the player can open it. */
export function storeGeneratedLesson(record: GeneratedLessonRecord): void {
  try {
    session()?.setItem(GENERATED_PREFIX + record.lesson.id, JSON.stringify(record))
  } catch {
    // Storage full or blocked: the lesson can still be shown on the generate page.
  }
}

export function loadGeneratedLesson(id: string): GeneratedLessonRecord | null {
  try {
    const raw = session()?.getItem(GENERATED_PREFIX + id)
    if (!raw) return null
    const parsed = JSON.parse(raw) as Partial<GeneratedLessonRecord>
    const checked = parseAndCheckLesson(parsed.lesson)
    if (!checked.ok || (parsed.source !== 'live' && parsed.source !== 'fallback')) return null
    return { lesson: checked.lesson, source: parsed.source, model: parsed.model, createdAt: String(parsed.createdAt ?? '') }
  } catch {
    return null
  }
}

export type LessonLookup =
  | { kind: 'reviewed'; lesson: Lesson }
  | { kind: 'generated'; lesson: Lesson; source: 'live' | 'fallback'; model?: string }
  | { kind: 'missing' }

export function findLesson(id: string | undefined): LessonLookup {
  if (!id) return { kind: 'missing' }
  const lesson = reviewed.get(id)
  if (lesson) return { kind: 'reviewed', lesson }
  const generated = loadGeneratedLesson(id)
  if (generated) return { kind: 'generated', lesson: generated.lesson, source: generated.source, model: generated.model }
  return { kind: 'missing' }
}
