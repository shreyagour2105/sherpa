import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { LESSON_COMPLETED_EVENT, saveLessonProgress } from '../../engine/progressStorage'
import { DAILY_GOAL, XP, clearActivityForTests, dayKey, levelFor, loadActivity, recordActivity, streakInfo, totalXp, type ActivityEvent } from './activity'
import { computeBadges } from './badges'
import { courseContents, findContentItem, labLesson } from './courseContents'
import { installActivityRecorder, recordLessonCompletion } from './recorder'
import { COURSES, findCourse } from '../catalogue/courses'
import { findLesson } from '../lessons/lessonRegistry'

const at = (iso: string) => new Date(iso)
const ev = (refId: string, iso: string, kind: ActivityEvent['kind'] = 'lesson'): ActivityEvent => ({ refId, kind, title: refId, at: new Date(iso).toISOString(), xp: 0 })

beforeEach(() => {
  window.localStorage.clear()
  clearActivityForTests()
})
afterEach(() => window.localStorage.clear())

describe('XP', () => {
  it('awards XP for the first completion only, and assessments only for improvement', () => {
    expect(recordActivity({ refId: 'git-init', kind: 'lesson', title: 'git init' }).xp).toBe(XP.lesson)
    expect(recordActivity({ refId: 'git-init', kind: 'lesson', title: 'git init' }).xp).toBe(0)
    expect(recordActivity({ refId: 'lab-git-branching', kind: 'lab', title: 'lab' }).xp).toBe(XP.lab)
    expect(recordActivity({ refId: 'a', kind: 'assessment', title: 'a', score: { correct: 5, total: 8 } }).xp).toBe(50)
    expect(recordActivity({ refId: 'a', kind: 'assessment', title: 'a', score: { correct: 4, total: 8 } }).xp).toBe(0)
    expect(recordActivity({ refId: 'a', kind: 'assessment', title: 'a', score: { correct: 8, total: 8 } }).xp).toBe(30)
    expect(totalXp(loadActivity())).toBe(XP.lesson + XP.lab + 80)
  })
  it('computes levels', () => {
    expect(levelFor(0)).toEqual({ level: 1, intoLevel: 0, perLevel: 300 })
    expect(levelFor(650).level).toBe(3)
  })
})

describe('daily streak', () => {
  const now = at('2026-12-02T18:00:00')
  it(`needs ${DAILY_GOAL} different lessons in a day; repeating one lesson does not count twice`, () => {
    expect(streakInfo([ev('a', '2026-12-02T09:00:00'), ev('a', '2026-12-02T10:00:00')], now)).toMatchObject({ current: 0, todayCount: 1, todayQualifies: false })
    expect(streakInfo([ev('a', '2026-12-02T09:00:00'), ev('b', '2026-12-02T10:00:00')], now)).toMatchObject({ current: 1, todayCount: 2, todayQualifies: true })
  })
  it('two lessons on one day make one streak day, not two', () => {
    const s = streakInfo([ev('a', '2026-12-02T09:00:00'), ev('b', '2026-12-02T10:00:00'), ev('c', '2026-12-02T11:00:00'), ev('d', '2026-12-02T12:00:00')], now)
    expect(s.current).toBe(1)
  })
  it('counts consecutive days and stays alive until today ends', () => {
    const events = [ev('a', '2026-11-30T09:00:00'), ev('b', '2026-11-30T10:00:00'), ev('c', '2026-12-01T09:00:00'), ev('d', '2026-12-01T21:00:00')]
    expect(streakInfo(events, now)).toMatchObject({ current: 2, longest: 2, todayCount: 0 })
    expect(streakInfo(events, at('2026-12-03T08:00:00')).current).toBe(0)
  })
  it('labs and projects count as lessons; practice sets and assessments do not', () => {
    expect(streakInfo([ev('lab-x', '2026-12-02T09:00:00', 'lab'), ev('y', '2026-12-02T10:00:00')], now).todayQualifies).toBe(true)
    expect(streakInfo([ev('p', '2026-12-02T09:00:00', 'practice'), ev('y', '2026-12-02T10:00:00')], now).todayQualifies).toBe(false)
  })
  it('tracks the longest streak across a gap', () => {
    const events = ['2026-11-20', '2026-11-21', '2026-11-22', '2026-12-01'].flatMap((d) => [ev(`a${d}`, `${d}T09:00:00`), ev(`b${d}`, `${d}T10:00:00`)])
    expect(streakInfo(events, now)).toMatchObject({ current: 1, longest: 3 })
  })
  it('uses the local calendar day', () => {
    expect(dayKey(at('2026-12-02T23:59:00'))).toBe('2026-12-02')
  })
})

describe('badges', () => {
  it('starts with nothing earned and earns from real activity only', () => {
    expect(computeBadges([]).filter((b) => b.earned)).toEqual([])
    const events = [ev('git-init', '2026-12-02T09:00:00'), ev('git-status', '2026-12-02T10:00:00'), { ...ev('assessment-git-fundamentals', '2026-12-02T11:00:00', 'assessment'), score: { correct: 7, total: 8 } }]
    const earned = computeBadges(events, at('2026-12-02T18:00:00')).filter((b) => b.earned).map((b) => b.id)
    expect(earned).toEqual(expect.arrayContaining(['first-steps', 'daily-goal', 'badge-assessment-git-fundamentals']))
    expect(earned).not.toContain('streak-3')
  })
  it('awards a course badge only when every guided lesson is completed', () => {
    const course = findCourse('digital-electronics')!
    const now = new Date().toISOString()
    for (const id of course.lessonIds.slice(0, -1)) saveLessonProgress({ lessonId: id, stepIndex: 0, completedStepIds: [], status: 'completed', updatedAt: now, completedAt: now })
    expect(computeBadges([]).find((b) => b.id === 'course-digital-electronics')).toMatchObject({ earned: false, progress: { done: course.lessonIds.length - 1, total: course.lessonIds.length } })
    saveLessonProgress({ lessonId: course.lessonIds.at(-1)!, stepIndex: 0, completedStepIds: [], status: 'completed', updatedAt: now, completedAt: now })
    expect(computeBadges([]).find((b) => b.id === 'course-digital-electronics')?.earned).toBe(true)
  })
})

describe('course contents', () => {
  it('every available course has guided lessons, and each full pathway adds a challenge lab, final project and assessment', () => {
    for (const c of COURSES.filter((x) => x.status === 'available')) {
      const kinds = courseContents(c).flatMap((m) => m.items.filter((i) => i.status === 'available').map((i) => i.kind))
      expect(kinds, c.id).toEqual(expect.arrayContaining(['lesson']))
    }
    // The original five courses have the complete learning pathway; the newer
    // practice-simulator courses are shorter, lesson-only offerings for now.
    for (const id of ['cad-fundamentals', 'digital-electronics', 'github-collaboration', 'git-fundamentals', 'numerical-computing']) {
      const c = findCourse(id)!
      const kinds = courseContents(c).flatMap((m) => m.items.filter((i) => i.status === 'available').map((i) => i.kind))
      expect(kinds, c.id).toEqual(expect.arrayContaining(['lesson', 'lab', 'project', 'assessment']))
    }
  })
  it('keeps every reviewed course lesson reachable', () => {
    for (const c of COURSES.filter((x) => x.status === 'available')) {
      const ids = courseContents(c).flatMap((m) => m.items.map((i) => i.id))
      for (const id of c.lessonIds) expect(ids, `${c.id} ${id}`).toContain(id)
    }
  })
  it('turns a lesson into a task list for independent labs', () => {
    const found = findLesson('cad-build-to-spec')
    if (found.kind !== 'reviewed') throw new Error('lesson missing')
    const lab = labLesson(found.lesson)
    expect(lab.id).toBe('lab-cad-build-to-spec')
    expect(lab.steps[0]!.narration).toMatch(/^Task 1 of 3: /)
    expect(lab.steps.map((s) => s.completion)).toEqual(found.lesson.steps.map((s) => s.completion))
    expect(findContentItem('lab-cad-build-to-spec')?.item.kind).toBe('lab')
    expect(findContentItem('lab-cad-mounting-bracket')?.item.kind).toBe('project')
  })
})

describe('recorder', () => {
  it('records a finished lesson run from the progress store, once per run', () => {
    installActivityRecorder()
    const now = new Date().toISOString()
    let fired = 0
    window.addEventListener(LESSON_COMPLETED_EVENT, () => fired++)
    saveLessonProgress({ lessonId: 'git-init', stepIndex: 1, completedStepIds: [], status: 'in_progress', updatedAt: now })
    saveLessonProgress({ lessonId: 'git-init', stepIndex: 2, completedStepIds: [], status: 'completed', updatedAt: now, completedAt: now })
    saveLessonProgress({ lessonId: 'git-init', stepIndex: 2, completedStepIds: [], status: 'completed', updatedAt: now, completedAt: now })
    expect(fired).toBe(1)
    expect(loadActivity()).toEqual([expect.objectContaining({ refId: 'git-init', kind: 'lesson', courseId: 'git-fundamentals', xp: XP.lesson })])
  })
  it('classifies lab runs', () => {
    expect(recordLessonCompletion('lab-git-workflow-challenge')).toMatchObject({ kind: 'project', courseId: 'git-fundamentals', xp: XP.project })
  })
})
