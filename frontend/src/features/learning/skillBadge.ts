import type { Course } from '../catalogue/courses'
import { allContentItems, type ContentItem } from './courseContents'

/** What a learner must genuinely finish to earn a course's skill badge: every lesson, the challenge lab and the final project. */
export function requiredItems(course: Course): ContentItem[] {
  return allContentItems(course).filter((i) => i.status === 'available' && (i.kind === 'lesson' || i.kind === 'lab' || i.kind === 'project'))
}

export interface SkillBadgeStatus {
  done: number
  total: number
  earned: boolean
  /** Lessons still to finish; challenge labs and projects stay locked until this reaches 0. */
  lessonsLeft: number
}

export function skillBadgeStatus(course: Course, isDone: (id: string) => boolean): SkillBadgeStatus {
  const req = requiredItems(course)
  const done = req.filter((i) => isDone(i.id)).length
  return {
    done,
    total: req.length,
    earned: req.length > 0 && done === req.length,
    lessonsLeft: req.filter((i) => i.kind === 'lesson' && !isDone(i.id)).length,
  }
}
