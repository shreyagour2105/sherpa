import { COURSES } from '../catalogue/courses'
import { loadLessonProgress } from '../../engine/progressStorage'
import { type ActivityEvent, DAILY_GOAL, lessonsPerDay, streakInfo } from './activity'
import { skillBadgeStatus } from './skillBadge'
import { PRACTICE_SETS, allContentItems, capstoneShortTitle } from './courseContents'

/** Skill badges. Each is earned from the activity log or saved lesson progress, never granted by hand. */
export type BadgeCategory = 'Course' | 'Challenge lab' | 'Final project' | 'Assessment' | 'Habit' | 'Skill'

export interface Badge {
  id: string
  title: string
  category: BadgeCategory
  criteria: string
  earned: boolean
  earnedAt?: string
  /** For partly done badges, e.g. 3 of 7 lessons. */
  progress?: { done: number; total: number }
  courseId?: string
}

function firstAt(events: readonly ActivityEvent[], pred: (e: ActivityEvent) => boolean): string | undefined {
  return events.find(pred)?.at
}

export function computeBadges(events: readonly ActivityEvent[], now = new Date()): Badge[] {
  const badges: Badge[] = []
  const sorted = [...events].sort((a, b) => a.at.localeCompare(b.at))

  const firstLesson = firstAt(sorted, (e) => e.kind === 'lesson')
  badges.push({ id: 'first-steps', title: 'First steps', category: 'Habit', criteria: 'Complete your first lesson.', earned: Boolean(firstLesson), earnedAt: firstLesson })

  const days = lessonsPerDay(sorted)
  const firstGoalDay = [...days.entries()].filter(([, s]) => s.size >= DAILY_GOAL).map(([d]) => d).sort()[0]
  badges.push({ id: 'daily-goal', title: 'Daily goal', category: 'Habit', criteria: `Complete ${DAILY_GOAL} different lessons in one day.`, earned: Boolean(firstGoalDay), earnedAt: firstGoalDay ? `${firstGoalDay}T12:00:00.000Z` : undefined })

  const streak = streakInfo(sorted, now)
  for (const n of [3, 7, 30]) {
    badges.push({ id: `streak-${n}`, title: `${n}-day streak`, category: 'Habit', criteria: `Meet the daily goal ${n} days in a row.`, earned: streak.longest >= n, progress: { done: Math.min(streak.longest, n), total: n } })
  }

  for (const course of COURSES) {
    if (course.status !== 'available') continue
    const done = course.lessonIds.filter((id) => loadLessonProgress(id)?.status === 'completed').length
    const total = course.lessonIds.length
    const lastAt = done === total ? sorted.filter((e) => e.courseId === course.id && e.kind === 'lesson').at(-1)?.at : undefined
    badges.push({ id: `course-${course.id}`, title: `${course.title} graduate`, category: 'Course', criteria: `Complete all ${total} guided lessons in ${course.title}.`, earned: done === total, earnedAt: lastAt, progress: { done, total }, courseId: course.id })

    const isDone = (id: string) => sorted.some((e) => e.refId === id) || loadLessonProgress(id)?.status === 'completed'
    const skill = skillBadgeStatus(course, isDone)
    badges.push({
      id: `skill-${course.id}`,
      title: `${course.title} skill badge`,
      category: 'Skill',
      criteria: `Finish every lesson, the challenge lab and the final project in ${course.title}.`,
      earned: skill.earned,
      earnedAt: skill.earned ? sorted.filter((e) => e.courseId === course.id).at(-1)?.at : undefined,
      progress: { done: skill.done, total: skill.total },
      courseId: course.id,
    })

    for (const item of allContentItems(course)) {
      if (item.kind !== 'lab' && item.kind !== 'project' && item.kind !== 'assessment') continue
      if (item.kind === 'assessment') {
        const pass = firstAt(sorted, (e) => e.refId === item.id && Boolean(e.score) && e.score!.correct / e.score!.total >= 0.8)
        badges.push({ id: `badge-${item.id}`, title: `${course.title} assessed`, category: 'Assessment', criteria: `Score 80% or more on the ${course.title} assessment.`, earned: Boolean(pass), earnedAt: pass, courseId: course.id })
        continue
      }
      const at = firstAt(sorted, (e) => e.refId === item.id)
      badges.push({
        id: `badge-${item.id}`,
        title: capstoneShortTitle(item.title),
        category: item.kind === 'lab' ? 'Challenge lab' : 'Final project',
        criteria: `Complete the ${course.title} ${item.kind === 'lab' ? 'challenge lab' : 'final project'}.`,
        earned: Boolean(at),
        earnedAt: at,
        courseId: course.id,
      })
    }
  }

  const deSets = PRACTICE_SETS['digital-electronics'] ?? []
  const solved = deSets.filter((s) => sorted.some((e) => e.refId === `practice-${s.id}`)).length
  badges.push({ id: 'logic-thinker', title: 'Logic thinker', category: 'Skill', criteria: 'Finish every Digital Electronics practice set.', earned: solved === deSets.length && deSets.length > 0, progress: { done: solved, total: deSets.length } })

  return badges
}
