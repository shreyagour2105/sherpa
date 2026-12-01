import { useMemo, useState } from 'react'
import { SiteFooter, SiteHeader } from '../components/SiteHeader'
import { CourseCard } from '../features/catalogue/CourseCard'
import { CATEGORIES, COURSES, STATUS_LABEL, type CourseCategory, type CourseStatus } from '../features/catalogue/courses'

const STATUSES: CourseStatus[] = ['available', 'in_development', 'upcoming']

const chip = (active: boolean) =>
  [
    'cursor-pointer rounded-full border px-3 py-1.5 text-sm focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#56764B]',
    active ? 'border-[#252923] bg-[#252923] text-[#F4F2EC]' : 'border-[#252923]/20 bg-white hover:border-[#252923]/50',
  ].join(' ')

export function CataloguePage() {
  const [query, setQuery] = useState('')
  const [category, setCategory] = useState<CourseCategory | 'all'>('all')
  const [status, setStatus] = useState<CourseStatus | 'all'>('all')

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase()
    return COURSES.filter(
      (c) =>
        (category === 'all' || c.category === category) &&
        (status === 'all' || c.status === status) &&
        (!q || [c.title, c.description, c.category, ...c.objectives].join(' ').toLowerCase().includes(q)),
    )
  }, [query, category, status])

  const clear = () => {
    setQuery('')
    setCategory('all')
    setStatus('all')
  }

  return (
    <div className="min-h-screen bg-[#F4F2EC] text-[#252923]">
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-6 pb-20 pt-6">
        <h1 className="font-serif text-4xl tracking-tight sm:text-5xl">Explore courses</h1>
        <p className="mt-3 max-w-2xl text-[#252923]/75">
          Every course runs in its own practice simulator, with Ecto pointing the way. Pick a tool and start with lesson 1 — no
          account needed.
        </p>

        <div className="mt-8 space-y-3">
          <div>
            <label htmlFor="course-search" className="sr-only">
              Search courses
            </label>
            <input
              id="course-search"
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search courses, e.g. “gcc” or “branch”"
              className="w-full max-w-md rounded-md border border-[#252923]/20 bg-white px-3 py-2 text-sm outline-none focus-visible:border-[#56764B] focus-visible:ring-2 focus-visible:ring-[#56764B]/30"
            />
          </div>
          <div role="group" aria-label="Filter by category" className="flex flex-wrap gap-2">
            <button type="button" aria-pressed={category === 'all'} onClick={() => setCategory('all')} className={chip(category === 'all')}>
              All categories
            </button>
            {CATEGORIES.map((c) => (
              <button key={c} type="button" aria-pressed={category === c} onClick={() => setCategory(c)} className={chip(category === c)}>
                {c}
              </button>
            ))}
          </div>
          {/* Only worth showing while some courses are still being built. */}
          {STATUSES.filter((s) => COURSES.some((c) => c.status === s)).length > 1 && (
          <div role="group" aria-label="Filter by availability" className="flex flex-wrap gap-2">
            <button type="button" aria-pressed={status === 'all'} onClick={() => setStatus('all')} className={chip(status === 'all')}>
              Any status
            </button>
            {STATUSES.filter((s) => COURSES.some((c) => c.status === s)).map((s) => (
              <button key={s} type="button" aria-pressed={status === s} onClick={() => setStatus(s)} className={chip(status === s)}>
                {STATUS_LABEL[s]} <span className="opacity-70">{COURSES.filter((c) => c.status === s).length}</span>
              </button>
            ))}
          </div>
          )}
        </div>

        <p className="mt-6 text-sm text-[#252923]/70" aria-live="polite">
          {visible.length === COURSES.length ? `${COURSES.length} courses` : `${visible.length} of ${COURSES.length} courses`}
        </p>

        {visible.length > 0 ? (
          <ul className="mt-3 grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="Course list">
            {visible.map((course) => (
              <li key={course.id}>
                <CourseCard course={course} />
              </li>
            ))}
          </ul>
        ) : (
          <div className="mt-3 rounded-lg border border-dashed border-[#252923]/25 p-10 text-center">
            <p className="font-medium">No courses match those filters.</p>
            <button type="button" onClick={clear} className="mt-3 cursor-pointer text-sm font-medium text-[#3f5a37] underline underline-offset-4">
              Clear search and filters
            </button>
          </div>
        )}
      </main>
      <SiteFooter />
    </div>
  )
}
