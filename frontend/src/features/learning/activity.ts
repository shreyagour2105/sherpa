import { useEffect, useState } from 'react'
import { REVIEWED_LESSON_IDS } from '../lessons/lessonRegistry'
import { loadLessonProgress } from '../../engine/progressStorage'
import type { ContentKind } from './courseContents'

/**
 * The learner's activity log: one entry per real completion in this browser (a lesson, practice
 * set, challenge lab, final project or assessment attempt). XP, streaks, badges and the learning
 * history are all derived from this log, so there are no invented numbers anywhere.
 */

export interface ActivityEvent {
  /** What was completed: a lesson id, lab-<lesson>, practice-<set>, lab-<set>/project-<set> or assessment-<course>. */
  refId: string
  kind: ContentKind
  title: string
  courseId?: string
  /** ISO time of completion. */
  at: string
  /** XP awarded for this event. Repeats earn nothing; assessments earn only improvement. */
  xp: number
  /** Assessment score, as correct / total. */
  score?: { correct: number; total: number }
}

export const XP = { lesson: 50, practice: 30, lab: 120, project: 200, assessmentPerQuestion: 10 } as const
/** A day counts toward the streak once the learner completes this many different lessons that day. */
export const DAILY_GOAL = 2
export const XP_PER_LEVEL = 300

const KEY = 'sherpa.activity.v1'
const MAX_EVENTS = 1000
const CHANGE_EVENT = 'sherpa:activity'

function storage(): Storage | null {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null
  } catch {
    return null
  }
}

function isEvent(v: unknown): v is ActivityEvent {
  if (!v || typeof v !== 'object') return false
  const e = v as Record<string, unknown>
  return typeof e.refId === 'string' && typeof e.kind === 'string' && typeof e.title === 'string' && typeof e.at === 'string' && typeof e.xp === 'number'
}

export function loadActivity(): ActivityEvent[] {
  try {
    const raw = storage()?.getItem(KEY)
    if (!raw) return []
    const parsed: unknown = JSON.parse(raw)
    return Array.isArray(parsed) ? parsed.filter(isEvent) : []
  } catch {
    return []
  }
}

function saveActivity(events: ActivityEvent[]): void {
  try {
    storage()?.setItem(KEY, JSON.stringify(events.slice(-MAX_EVENTS)))
  } catch {
    // Storage full or blocked: progress still shows for this page.
  }
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(CHANGE_EVENT))
}

export interface RecordInput {
  refId: string
  kind: ContentKind
  title: string
  courseId?: string
  at?: Date
  score?: { correct: number; total: number }
}

function baseXp(kind: ContentKind): number {
  return kind === 'lesson' ? XP.lesson : kind === 'practice' ? XP.practice : kind === 'lab' ? XP.lab : kind === 'project' ? XP.project : 0
}

/** Adds a completion and returns the stored event (with the XP it actually earned). */
export function recordActivity(input: RecordInput, events = loadActivity()): ActivityEvent {
  const previous = events.filter((e) => e.refId === input.refId)
  let xp = 0
  if (input.kind === 'assessment' && input.score) {
    const best = Math.max(0, ...previous.map((e) => e.score?.correct ?? 0))
    xp = Math.max(0, input.score.correct - best) * XP.assessmentPerQuestion
  } else if (previous.length === 0) {
    xp = baseXp(input.kind)
  }
  const event: ActivityEvent = {
    refId: input.refId,
    kind: input.kind,
    title: input.title,
    ...(input.courseId ? { courseId: input.courseId } : {}),
    at: (input.at ?? new Date()).toISOString(),
    xp,
    ...(input.score ? { score: input.score } : {}),
  }
  saveActivity([...events, event])
  return event
}

/** Local calendar day, so a streak follows the learner's own midnight. */
export function dayKey(d: Date): string {
  const y = d.getFullYear()
  const m = String(d.getMonth() + 1).padStart(2, '0')
  const day = String(d.getDate()).padStart(2, '0')
  return `${y}-${m}-${day}`
}

function addDays(d: Date, n: number): Date {
  const c = new Date(d)
  c.setDate(c.getDate() + n)
  return c
}

const STREAK_KINDS: ReadonlySet<ContentKind> = new Set(['lesson', 'lab', 'project'])

/** Distinct lessons (including labs and projects) completed on each local day. */
export function lessonsPerDay(events: readonly ActivityEvent[]): Map<string, Set<string>> {
  const days = new Map<string, Set<string>>()
  for (const e of events) {
    if (!STREAK_KINDS.has(e.kind)) continue
    const k = dayKey(new Date(e.at))
    const set = days.get(k) ?? new Set<string>()
    set.add(e.refId)
    days.set(k, set)
  }
  return days
}

export interface StreakInfo {
  current: number
  longest: number
  todayCount: number
  todayQualifies: boolean
  /** Qualifying days, newest first, at most the last 14. */
  recentDays: { day: string; count: number; qualifies: boolean }[]
}

/**
 * A streak day needs DAILY_GOAL different lessons completed that day. The current streak counts
 * back from today, or from yesterday while today's goal is still open, so it doesn't reset at midnight.
 */
export function streakInfo(events: readonly ActivityEvent[], now = new Date()): StreakInfo {
  const days = lessonsPerDay(events)
  const qualifies = (d: Date) => (days.get(dayKey(d))?.size ?? 0) >= DAILY_GOAL
  const todayCount = days.get(dayKey(now))?.size ?? 0
  let cursor = qualifies(now) ? now : addDays(now, -1)
  let current = 0
  while (qualifies(cursor)) {
    current++
    cursor = addDays(cursor, -1)
  }
  const sorted = [...days.keys()].sort()
  let longest = 0
  let run = 0
  let prev: string | null = null
  for (const k of sorted) {
    if ((days.get(k)?.size ?? 0) < DAILY_GOAL) {
      run = 0
      prev = k
      continue
    }
    const expected = prev ? dayKey(addDays(new Date(`${prev}T12:00:00`), 1)) : null
    run = prev && expected === k && run > 0 ? run + 1 : 1
    longest = Math.max(longest, run)
    prev = k
  }
  const recentDays = Array.from({ length: 14 }, (_, i) => {
    const d = addDays(now, -i)
    const count = days.get(dayKey(d))?.size ?? 0
    return { day: dayKey(d), count, qualifies: count >= DAILY_GOAL }
  })
  return { current, longest: Math.max(longest, current), todayCount, todayQualifies: todayCount >= DAILY_GOAL, recentDays }
}

export function totalXp(events: readonly ActivityEvent[]): number {
  return events.reduce((sum, e) => sum + e.xp, 0)
}

export function levelFor(xp: number): { level: number; intoLevel: number; perLevel: number } {
  return { level: Math.floor(xp / XP_PER_LEVEL) + 1, intoLevel: xp % XP_PER_LEVEL, perLevel: XP_PER_LEVEL }
}

/**
 * Lessons completed before the activity log existed are added once, dated from their saved
 * completion time, so a returning learner keeps what they earned.
 */
export function backfillFromProgress(titleFor: (id: string) => { title: string; courseId?: string } | null): void {
  const events = loadActivity()
  const known = new Set(events.map((e) => e.refId))
  const added: ActivityEvent[] = []
  for (const id of REVIEWED_LESSON_IDS) {
    if (known.has(id)) continue
    const p = loadLessonProgress(id)
    if (p?.status !== 'completed') continue
    const meta = titleFor(id)
    if (!meta) continue
    added.push({ refId: id, kind: 'lesson', title: meta.title, ...(meta.courseId ? { courseId: meta.courseId } : {}), at: p.completedAt ?? p.updatedAt, xp: XP.lesson })
  }
  if (added.length) saveActivity([...events, ...added].sort((a, b) => a.at.localeCompare(b.at)))
}

/** Re-renders when any page records activity (this tab or another). */
export function useActivity(): ActivityEvent[] {
  const [events, setEvents] = useState(loadActivity)
  useEffect(() => {
    const update = () => setEvents(loadActivity())
    window.addEventListener(CHANGE_EVENT, update)
    const onStorage = (e: StorageEvent) => {
      if (e.key === KEY) update()
    }
    window.addEventListener('storage', onStorage)
    return () => {
      window.removeEventListener(CHANGE_EVENT, update)
      window.removeEventListener('storage', onStorage)
    }
  }, [])
  return events
}

export function clearActivityForTests(): void {
  try {
    storage()?.removeItem(KEY)
  } catch {
    // ignore
  }
}
