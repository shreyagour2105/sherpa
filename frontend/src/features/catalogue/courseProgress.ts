import { loadLessonProgress } from '../../engine/progressStorage'
import { findLesson } from '../lessons/lessonRegistry'
import type { Course } from './courses'

export interface CourseProgress {
  completedLessons: number
  totalLessons: number
  /** First lesson not yet completed (or the first lesson if all are done). */
  nextLessonId: string | null
  started: boolean
}

/** Real progress only: counts lessons this browser has completed. */
export function courseProgress(course: Course): CourseProgress {
  const total = course.lessonIds.length
  let completed = 0
  let started = false
  let next: string | null = null
  for (const id of course.lessonIds) {
    const p = loadLessonProgress(id)
    if (p) started = true
    if (p?.status === 'completed') completed++
    else if (!next) next = id
  }
  return { completedLessons: completed, totalLessons: total, nextLessonId: next ?? course.lessonIds[0] ?? null, started }
}

/** Sum of reviewed lesson durations, only for courses that have lessons. */
export function courseMinutes(course: Course): number | null {
  if (course.lessonIds.length === 0) return null
  let total = 0
  for (const id of course.lessonIds) {
    const found = findLesson(id)
    if (found.kind !== 'missing') total += found.lesson.estimatedDuration
  }
  return total || null
}
