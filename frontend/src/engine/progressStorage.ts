import { LessonProgressSchema, type LessonProgress } from '@sherpa/shared'

const STORAGE_PREFIX = 'sherpa.progress.'
/** Fired on window when a lesson run is completed. detail: { lessonId, at }. */
export const LESSON_COMPLETED_EVENT = 'sherpa:lesson-completed'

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
    const before = loadLessonProgress(valid.lessonId)
    storage.setItem(`${STORAGE_PREFIX}${valid.lessonId}`, JSON.stringify(valid))
    // A run that has just finished (first time or a fresh practice run) is announced once.
    if (valid.status === 'completed' && before?.status !== 'completed' && typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent(LESSON_COMPLETED_EVENT, { detail: { lessonId: valid.lessonId, at: valid.completedAt ?? valid.updatedAt } }))
    }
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
