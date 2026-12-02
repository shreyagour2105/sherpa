import { assessmentFor } from './assessments'
import { PRACTICE_CAPSTONES } from './assessmentsPractice'
import type { Lesson } from '@sherpa/shared'
import { COURSES, findCourse, type Course } from '../catalogue/courses'
import { findLesson } from '../lessons/lessonRegistry'
import { getQuizForCourse } from '../quiz/quizLoader'

/**
 * Course contents in the shape learners see on the course page and in the lesson player's
 * contents menu: modules of guided lessons, then hands-on practice, an independent challenge lab,
 * a final project and an assessment. Everything listed here opens a working page; anything not
 * built yet is marked "Upcoming" and is never presented as playable.
 */

export type ContentKind = 'lesson' | 'practice' | 'lab' | 'project' | 'assessment'

export interface ContentItem {
  /** Stable id used for progress and achievements (lesson id, lab-<lesson>, practice set id, assessment-<course>). */
  id: string
  kind: ContentKind
  title: string
  /** Route inside the app. Absent for upcoming items. */
  href?: string
  status: 'available' | 'upcoming'
  note?: string
  minutes?: number
}

export interface ContentModule {
  id: string
  title: string
  summary: string
  items: ContentItem[]
}

/** Independent work for each course: a challenge lab and a final project. */
interface Capstone {
  kind: 'lab' | 'project'
  title: string
  brief: string
  /** A reviewed lesson replayed in independent mode, or a practice set. */
  lessonId?: string
  practiceSet?: string
  /** An independent assessment defined in assessments.ts. */
  assessmentId?: string
}

const CAPSTONES: Record<string, Capstone[]> = {
  'cad-fundamentals': [
    { kind: 'lab', title: 'Challenge lab: build a base plate to spec', brief: 'Read a short drawing and model a 120 × 80 × 25 mm plate with no demonstrations.', lessonId: 'cad-build-to-spec' },
    { kind: 'project', title: 'Final project: mounting bracket', brief: 'Model a complete bracket from sketch to fillet on your own.', lessonId: 'cad-mounting-bracket' },
  ],
  'digital-electronics': [
    { kind: 'lab', title: 'Challenge lab: design a circuit from a truth table', brief: 'Pick the gates yourself until your circuit matches each target table.', practiceSet: 'circuit-design' },
    { kind: 'project', title: 'Final project: a full adder and binary addition', brief: 'Build a full adder from gates, then add binary numbers with it.', practiceSet: 'full-adder' },
  ],
  'github-collaboration': [
    { kind: 'lab', title: 'Challenge lab: open a pull request unaided', brief: 'Branch, commit and open a pull request with only the task list to go on.', lessonId: 'github-first-pr' },
    { kind: 'project', title: 'Final project: merge a reviewed contribution', brief: 'Take a contribution from review to merge on your own.', lessonId: 'github-merge-pr' },
  ],
  'git-fundamentals': [
    { kind: 'lab', title: 'Challenge lab: branch and commit unaided', brief: 'Create and use a branch with only the task list to go on.', lessonId: 'git-branching' },
    { kind: 'project', title: 'Final project: complete Git workflow', brief: 'Run an end-to-end workflow from init to merge on your own.', lessonId: 'git-workflow-challenge' },
  ],
  'numerical-computing': [
    { kind: 'lab', title: 'Challenge lab: solve a linear system', brief: 'Set up and solve a system of equations with only the task list.', lessonId: 'octave-linear-equations' },
    { kind: 'project', title: 'Final project: engineering signal analysis', brief: 'Generate, analyse and plot a signal on your own.', lessonId: 'octave-signal-project' },
  ],
}

for (const [courseId, ids] of Object.entries(PRACTICE_CAPSTONES)) {
  CAPSTONES[courseId] = ids.map((id, i) => {
    const a = assessmentFor(id)!
    return { kind: i === 0 ? 'lab' : 'project', title: `${i === 0 ? 'Challenge lab' : 'Final project'}: ${a.title}`, brief: a.brief, assessmentId: id }
  })
}

/** Interactive theory and practice sets, by course. Each set lives at /practice/<course>#<set>. */
export const PRACTICE_SETS: Record<string, { id: string; title: string; note: string }[]> = {
  'digital-electronics': [
    { id: 'boolean-calculator', title: 'Boolean algebra calculator', note: 'Type any expression and test it' },
    { id: 'predict-output', title: 'Predict the output', note: 'Work out each gate’s output yourself' },
    { id: 'expression-tables', title: 'Truth tables from expressions', note: 'Fill in every row, then check' },
    { id: 'binary-math', title: 'Arithmetic with logic gates', note: 'Add binary numbers bit by bit' },
  ],
}

export const LAB_PREFIX = 'lab-'
export const labId = (lessonId: string) => `${LAB_PREFIX}${lessonId}`
export const assessmentId = (courseId: string) => `assessment-${courseId}`

function lessonItem(lessonId: string, title?: string): ContentItem | null {
  const found = findLesson(lessonId)
  if (found.kind === 'missing') return null
  return {
    id: lessonId,
    kind: 'lesson',
    title: title ?? found.lesson.title,
    href: `/learn/${lessonId}`,
    status: 'available',
    minutes: found.lesson.estimatedDuration,
  }
}

function capstoneItem(courseId: string, c: Capstone): ContentItem | null {
  if (c.assessmentId) return { id: labId(c.assessmentId), kind: c.kind, title: c.title, note: c.brief, href: `/lab/${c.assessmentId}`, status: 'available', minutes: 15 }
  if (c.lessonId) {
    const found = findLesson(c.lessonId)
    if (found.kind === 'missing') return null
    return { id: labId(c.lessonId), kind: c.kind, title: c.title, note: c.brief, href: `/lab/${c.lessonId}`, status: 'available', minutes: found.lesson.estimatedDuration + 3 }
  }
  return { id: `${c.kind}-${c.practiceSet}`, kind: c.kind, title: c.title, note: c.brief, href: `/practice/${courseId}#${c.practiceSet}`, status: 'available', minutes: 10 }
}

const contentsCache = new Map<string, ContentModule[]>()

export function courseContents(course: Course): ContentModule[] {
  const cached = contentsCache.get(course.id)
  if (cached) return cached
  const modules: ContentModule[] = []

  if (course.status === 'available' && course.curriculum) {
    for (const mod of course.curriculum) {
      const items: ContentItem[] = []
      for (const item of mod.items) {
        const spec = item.status === 'available' && item.assessmentId ? assessmentFor(item.assessmentId) : null
        if (spec) {
          items.push({ id: labId(spec.id), kind: spec.kind, title: item.title, note: item.note, href: `/lab/${spec.id}`, status: 'available', minutes: 20 })
        } else if (item.status === 'available' && item.lessonId) {
          const li = lessonItem(item.lessonId, item.title)
          if (li) items.push(li)
        } else {
          items.push({ id: item.id, kind: 'lesson', title: item.title, status: 'upcoming', note: item.note })
        }
      }
      modules.push({ id: mod.id, title: mod.title, summary: mod.summary, items })
    }
  } else if (course.status === 'available') {
    // Courses without a written curriculum: one module per lesson, titled from the course outline.
    course.lessonIds.forEach((id, i) => {
      const li = lessonItem(id)
      if (!li) return
      const outline = course.modules[i]
      modules.push({ id: `${course.id}-m${i + 1}`, title: `Module ${i + 1}: ${outline?.title ?? li.title}`, summary: outline?.summary ?? '', items: [li] })
    })
  } else {
    course.modules.forEach((m, i) =>
      modules.push({ id: `${course.id}-m${i + 1}`, title: `Module ${i + 1}: ${m.title}`, summary: m.summary, items: [{ id: `${course.id}-m${i + 1}-planned`, kind: 'lesson', title: m.title, status: 'upcoming' }] }),
    )
    contentsCache.set(course.id, modules)
    return modules
  }

  const practice = PRACTICE_SETS[course.id]
  if (practice) {
    modules.push({
      id: `${course.id}-practice`,
      title: 'Interactive theory and practice',
      summary: 'Short explanations with exercises you answer yourself. Every answer is checked exactly.',
      items: practice.map((p) => ({ id: `practice-${p.id}`, kind: 'practice' as const, title: p.title, note: p.note, href: `/practice/${course.id}#${p.id}`, status: 'available' as const, minutes: 5 })),
    })
  }

  const caps = (CAPSTONES[course.id] ?? []).map((c) => capstoneItem(course.id, c)).filter((x): x is ContentItem => Boolean(x))
  if (caps.length) {
    modules.push({ id: `${course.id}-capstone`, title: 'Challenge lab and final project', summary: 'Independent work: a task list, progressive hints and no step-by-step demonstrations.', items: caps })
  }

  const quiz = getQuizForCourse(course.id)
  if (quiz.length) {
    modules.push({
      id: `${course.id}-assessment`,
      title: 'Assessment',
      summary: `${quiz.length} questions graded instantly. Score 80% or more to earn the course assessment badge.`,
      items: [{ id: assessmentId(course.id), kind: 'assessment', title: `${course.title} assessment`, href: `/courses/${course.id}#assessment`, status: 'available', minutes: Math.ceil(quiz.length * 0.75) }],
    })
  }

  contentsCache.set(course.id, modules)
  return modules
}

export function allContentItems(course: Course): ContentItem[] {
  return courseContents(course).flatMap((m) => m.items)
}

export interface ItemLookup {
  course: Course
  item: ContentItem
}

/** Finds the course item for an activity id (lesson id, lab id, practice id or assessment id). */
export function findContentItem(id: string): ItemLookup | null {
  for (const course of COURSES) {
    if (course.status !== 'available') continue
    const item = allContentItems(course).find((i) => i.id === id)
    if (item) return { course, item }
  }
  return null
}

/** The independent-mode version of a reviewed lesson: a task list instead of step-by-step narration. */
export function labLesson(lesson: Lesson): Lesson {
  return {
    ...lesson,
    id: labId(lesson.id),
    steps: lesson.steps.map((s, i) => ({
      ...s,
      narration: `Task ${i + 1} of ${lesson.steps.length}: ${s.title}. Work it out yourself. Use Hint for a nudge, then a clue, then a demonstration.`,
    })),
  }
}

export function capstoneForLesson(lessonId: string): { course: Course; capstone: Capstone } | null {
  for (const [courseId, caps] of Object.entries(CAPSTONES)) {
    const capstone = caps.find((c) => c.lessonId === lessonId)
    const course = findCourse(courseId)
    if (capstone && course) return { course, capstone }
  }
  return null
}

export const KIND_LABEL: Record<ContentKind, string> = {
  lesson: 'Guided lesson',
  practice: 'Practice',
  lab: 'Challenge lab',
  project: 'Final project',
  assessment: 'Assessment',
}

/** "Challenge lab: build a plate" → "Build a plate". */
export function capstoneShortTitle(title: string): string {
  const t = title.replace(/^(Challenge lab|Final project): /, '')
  return t.charAt(0).toUpperCase() + t.slice(1)
}
