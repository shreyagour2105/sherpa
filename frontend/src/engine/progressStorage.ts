import { LessonProgressSchema, type LessonProgress } from '@sherpa/shared'

const STORAGE_PREFIX = 'sherpa.progress.'

function getStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null
  } catch {
    return null
  }
}

export function loadLessonProgress(lessonId: string): LessonProgress | null {
  const storage = getStorage()
  if (!storage) return null
  try {
    const raw = storage.getItem(`${STORAGE_PREFIX}${lessonId}`)
    if (!raw) return null
    const parsed = LessonProgressSchema.safeParse(JSON.parse(raw))
    return parsed.success ? parsed.data : null
  } catch {
    return null
  }
}

export function saveLessonProgress(progress: LessonProgress): void {
  const storage = getStorage()
  if (!storage) return
  try {
    const valid = LessonProgressSchema.parse(progress)
    storage.setItem(`${STORAGE_PREFIX}${valid.lessonId}`, JSON.stringify(valid))
  } catch {
    // Ignore storage quota or serialization errors without crashing the lesson.
  }
}

export function clearLessonProgress(lessonId: string): void {
  const storage = getStorage()
  if (!storage) return
  try {
    storage.removeItem(`${STORAGE_PREFIX}${lessonId}`)
  } catch {
    // Ignore
  }
}
