import { LESSON_COMPLETED_EVENT } from '../../engine/progressStorage'
import { courseForLesson } from '../catalogue/courses'
import { findLesson } from '../lessons/lessonRegistry'
import { type ActivityEvent, backfillFromProgress, recordActivity } from './activity'
import { LAB_PREFIX, findContentItem } from './courseContents'

/** Turns a finished lesson run into an activity entry (lesson, challenge lab or final project). */
export function recordLessonCompletion(lessonId: string, at = new Date()): ActivityEvent | null {
  const content = findContentItem(lessonId)
  if (content) {
    return recordActivity({ refId: content.item.id, kind: content.item.kind, title: content.item.title, courseId: content.course.id, at })
  }
  // Generated lessons and reviewed lessons outside a course still count as lessons.
  const baseId = lessonId.startsWith(LAB_PREFIX) ? lessonId.slice(LAB_PREFIX.length) : lessonId
  const found = findLesson(baseId)
  if (found.kind === 'missing') return null
  return recordActivity({ refId: lessonId, kind: 'lesson', title: found.lesson.title, courseId: courseForLesson(baseId)?.id, at })
}

let installed = false

/** Installs the completion listener once for the whole app and adds earlier completions. */
export function installActivityRecorder(): void {
  if (installed || typeof window === 'undefined') return
  installed = true
  window.addEventListener(LESSON_COMPLETED_EVENT, (e) => {
    const detail = (e as CustomEvent<{ lessonId: string; at?: string }>).detail
    if (!detail?.lessonId) return
    const at = detail.at ? new Date(detail.at) : new Date()
    recordLessonCompletion(detail.lessonId, Number.isNaN(at.getTime()) ? new Date() : at)
  })
  backfillFromProgress((id) => {
    const content = findContentItem(id)
    if (content) return { title: content.item.title, courseId: content.course.id }
    const found = findLesson(id)
    return found.kind === 'missing' ? null : { title: found.lesson.title, courseId: courseForLesson(id)?.id }
  })
}
