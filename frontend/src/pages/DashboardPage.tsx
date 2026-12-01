import { Link } from 'react-router-dom'
import { SiteFooter, SiteHeader } from '../components/SiteHeader'
import { courseProgress } from '../features/catalogue/courseProgress'
import { COURSES } from '../features/catalogue/courses'
import { DAILY_GOAL, levelFor, streakInfo, totalXp, useActivity, type ActivityEvent } from '../features/learning/activity'
import { BadgeMark } from '../features/learning/BadgeMark'
import { computeBadges, type Badge } from '../features/learning/badges'
import { KIND_LABEL } from '../features/learning/courseContents'
import { StreakFlame } from '../features/learning/StreakFlame'

const dateFmt = new Intl.DateTimeFormat(undefined, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })
const dayFmt = new Intl.DateTimeFormat(undefined, { weekday: 'narrow' })

function Stat({ label, value, sub }: { label: string; value: React.ReactNode; sub?: React.ReactNode }) {
  return (
    <div className="rounded-xl border border-[var(--ink)]/12 bg-[var(--surface)] p-5">
      <p className="text-xs font-semibold uppercase tracking-wider text-[var(--ink)]/75">{label}</p>
      <div className="mt-2 font-serif text-4xl leading-none tracking-tight">{value}</div>
      {sub && <div className="mt-3 text-sm text-[var(--ink)]/75">{sub}</div>}
    </div>
  )
}

function BadgeTile({ badge }: { badge: Badge }) {
  return (
    <li
      className={[
        'flex gap-3 rounded-xl border p-4',
        badge.earned ? 'border-[var(--accent)]/40 bg-[var(--surface)]' : 'border-dashed border-[var(--ink)]/20 bg-transparent',
      ].join(' ')}
    >
      <BadgeMark category={badge.category} earned={badge.earned} />
      <div className="min-w-0">
        <p className={`font-medium ${badge.earned ? '' : 'text-[var(--ink)]/75'}`}>{badge.title}</p>
        <p className="text-xs text-[var(--ink)]/70">{badge.criteria}</p>
        <p className="mt-1 text-xs font-medium text-[var(--accent-strong)]">
          {badge.earned
            ? badge.earnedAt
              ? `Earned ${new Date(badge.earnedAt).toLocaleDateString()}`
              : 'Earned'
            : badge.progress
              ? `${badge.progress.done} of ${badge.progress.total}`
              : 'Not earned yet'}
        </p>
      </div>
    </li>
  )
}

function HistoryRow({ e }: { e: ActivityEvent }) {
  return (
    <li className="flex items-center justify-between gap-4 px-4 py-3">
      <div className="min-w-0">
        <p className="truncate font-medium">{e.title}</p>
        <p className="text-xs text-[var(--ink)]/70">
          {KIND_LABEL[e.kind]} · {dateFmt.format(new Date(e.at))}
          {e.score ? ` · ${e.score.correct}/${e.score.total} correct` : ''}
        </p>
      </div>
      <span className={`shrink-0 text-sm font-medium ${e.xp > 0 ? 'text-[var(--accent-strong)]' : 'text-[var(--ink)]/75'}`}>{e.xp > 0 ? `+${e.xp} XP` : 'practice'}</span>
    </li>
  )
}

export function DashboardPage() {
  const events = useActivity()
  const xp = totalXp(events)
  const { level, intoLevel, perLevel } = levelFor(xp)
  const streak = streakInfo(events)
  const badges = computeBadges(events)
  const earned = badges.filter((b) => b.earned)
  const courses = COURSES.filter((c) => c.status === 'available').map((c) => ({ course: c, p: courseProgress(c) }))
  const history = [...events].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 25)
  const empty = events.length === 0

  return (
    <div className="min-h-screen bg-[var(--paper)] text-[var(--ink)]">
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-6 pb-20 pt-4">
        <p className="text-sm text-[var(--ink)]/70">Saved in this browser</p>
        <h1 className="mt-1 font-serif text-4xl tracking-tight sm:text-5xl">My learning</h1>

        {empty && (
          <div className="mt-6 max-w-2xl rounded-xl border border-[var(--ink)]/15 bg-[var(--surface)] p-5">
            <p className="font-medium">Nothing here yet.</p>
            <p className="mt-1 text-sm text-[var(--ink)]/75">
              Finish a lesson to earn your first XP. Complete {DAILY_GOAL} different lessons in a day to start a streak.
            </p>
            <Link to="/learn/cad-orientation" className="mt-4 inline-block rounded-md bg-[var(--ink)] px-4 py-2.5 text-sm font-medium text-[var(--paper)] hover:bg-[var(--ink-hover)]">
              Start your first lesson
            </Link>
          </div>
        )}

        <section aria-label="Progress summary" className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <Stat
            label="Experience"
            value={`${xp} XP`}
            sub={
              <>
                <span>
                  Level {level} · {perLevel - intoLevel} XP to level {level + 1}
                </span>
                <span className="mt-2 block h-1.5 overflow-hidden rounded-full bg-[var(--ink)]/10" role="progressbar" aria-label="Progress to next level" aria-valuemin={0} aria-valuemax={perLevel} aria-valuenow={intoLevel}>
                  <span className="block h-full rounded-full bg-[var(--accent)]" style={{ width: `${(intoLevel / perLevel) * 100}%` }} />
                </span>
              </>
            }
          />
          <Stat
            label="Daily streak"
            value={
              <span className="inline-flex items-center gap-2">
                <StreakFlame active={streak.todayQualifies} size={30} />
                {streak.current} {streak.current === 1 ? 'day' : 'days'}
              </span>
            }
            sub={`Longest: ${streak.longest} ${streak.longest === 1 ? 'day' : 'days'}`}
          />
          <Stat
            label="Today’s goal"
            value={`${Math.min(streak.todayCount, DAILY_GOAL)} / ${DAILY_GOAL}`}
            sub={streak.todayQualifies ? 'Goal met. Today counts toward your streak.' : `Complete ${DAILY_GOAL - streak.todayCount} more different ${DAILY_GOAL - streak.todayCount === 1 ? 'lesson' : 'lessons'} today.`}
          />
          <Stat label="Badges" value={`${earned.length} / ${badges.length}`} sub={earned.length ? `Latest: ${[...earned].sort((a, b) => (b.earnedAt ?? '').localeCompare(a.earnedAt ?? ''))[0]?.title}` : 'Your first comes with your first lesson.'} />
        </section>

        <section aria-labelledby="calendar" className="mt-8">
          <h2 id="calendar" className="text-sm font-semibold uppercase tracking-wider text-[var(--ink)]/70">
            Last 14 days
          </h2>
          <ol className="mt-3 flex gap-1.5">
            {[...streak.recentDays].reverse().map((d) => (
              <li key={d.day} className="flex flex-col items-center gap-1" title={`${d.day}: ${d.count} ${d.count === 1 ? 'lesson' : 'lessons'}`}>
                <span
                  className={[
                    'block h-8 w-8 rounded-md border',
                    d.qualifies ? 'border-transparent bg-[var(--accent)]' : d.count > 0 ? 'border-[var(--accent)] bg-[var(--sage)]' : 'border-[var(--ink)]/15',
                  ].join(' ')}
                />
                <span className="text-[10px] text-[var(--ink)]/75">{dayFmt.format(new Date(`${d.day}T12:00:00`))}</span>
                <span className="sr-only">
                  {d.day}: {d.count} lessons{d.qualifies ? ', goal met' : ''}
                </span>
              </li>
            ))}
          </ol>
        </section>

        <div className="mt-10 grid gap-10 lg:grid-cols-[1.3fr_1fr]">
          <section aria-labelledby="courses">
            <h2 id="courses" className="font-serif text-2xl">
              Courses
            </h2>
            <ul className="mt-3 space-y-3">
              {courses.map(({ course, p }) => (
                <li key={course.id} className="rounded-xl border border-[var(--ink)]/12 bg-[var(--surface)] p-4">
                  <div className="flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <Link to={`/courses/${course.id}`} className="font-medium hover:text-[var(--accent)]">
                        {course.title}
                      </Link>
                      <p className="text-xs text-[var(--ink)]/70">
                        {p.completedLessons} of {p.totalLessons} lessons
                      </p>
                    </div>
                    {p.nextLessonId && (
                      <Link to={`/learn/${p.nextLessonId}`} className="shrink-0 rounded-md border border-[var(--ink)]/20 px-3 py-1.5 text-sm font-medium hover:bg-[var(--paper)]">
                        {p.completedLessons === p.totalLessons ? 'Practice' : p.started ? 'Continue' : 'Start'}
                      </Link>
                    )}
                  </div>
                  <span className="mt-3 block h-1.5 overflow-hidden rounded-full bg-[var(--ink)]/10">
                    <span className="block h-full rounded-full bg-[var(--accent)]" style={{ width: `${(p.completedLessons / Math.max(1, p.totalLessons)) * 100}%` }} />
                  </span>
                </li>
              ))}
            </ul>
          </section>

          <section aria-labelledby="history">
            <h2 id="history" className="font-serif text-2xl">
              Learning history
            </h2>
            {history.length ? (
              <ol className="mt-3 divide-y divide-[var(--ink)]/10 rounded-xl border border-[var(--ink)]/12 bg-[var(--surface)]">
                {history.map((e, i) => (
                  <HistoryRow key={`${e.refId}-${e.at}-${i}`} e={e} />
                ))}
              </ol>
            ) : (
              <p className="mt-3 text-sm text-[var(--ink)]/70">Completed lessons, labs and assessments will appear here.</p>
            )}
          </section>
        </div>

        <section aria-labelledby="badges" className="mt-12">
          <h2 id="badges" className="font-serif text-2xl">
            Badge collection
          </h2>
          <p className="mt-1 text-sm text-[var(--ink)]/70">Every badge is earned by finishing real work. Locked badges show what to do next.</p>
          <ul className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
            {[...earned, ...badges.filter((b) => !b.earned)].map((b) => (
              <BadgeTile key={b.id} badge={b} />
            ))}
          </ul>
        </section>
      </main>
      <SiteFooter />
    </div>
  )
}
