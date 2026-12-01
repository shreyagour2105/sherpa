import { useState } from 'react'
import { SiteFooter, SiteHeader } from '../components/SiteHeader'
import { CourseCard } from '../features/catalogue/CourseCard'
import { COURSES, STATUS_LABEL, type CourseStatus } from '../features/catalogue/courses'

type Filter = 'all' | CourseStatus

const FILTERS: Filter[] = ['all', 'available', 'in_development', 'upcoming']

export function CataloguePage() {
  const [filter, setFilter] = useState<Filter>('all')
  const visible = filter === 'all' ? COURSES : COURSES.filter((c) => c.status === filter)
  const count = (f: Filter) => (f === 'all' ? COURSES.length : COURSES.filter((c) => c.status === f).length)

  return (
    <div className="min-h-screen bg-[#F4F2EC] text-[#252923]">
      <SiteHeader />
      <main className="mx-auto max-w-6xl px-6 pb-20 pt-6">
        <h1 className="font-serif text-4xl tracking-tight sm:text-5xl">Courses</h1>
        <p className="mt-3 max-w-2xl text-[#252923]/75">
          Twelve tracks, honestly labelled. Only courses marked available can be played today; the rest show what we are
          building next.
        </p>

        <div role="group" aria-label="Filter by availability" className="mt-8 flex flex-wrap gap-2">
          {FILTERS.map((f) => (
            <button
              key={f}
              type="button"
              aria-pressed={filter === f}
              onClick={() => setFilter(f)}
              className={[
                'cursor-pointer rounded-full border px-3.5 py-1.5 text-sm',
                filter === f
                  ? 'border-[#252923] bg-[#252923] text-[#F4F2EC]'
                  : 'border-[#252923]/20 bg-white hover:border-[#252923]/50',
              ].join(' ')}
            >
              {f === 'all' ? 'All' : STATUS_LABEL[f]} <span className="opacity-70">{count(f)}</span>
            </button>
          ))}
        </div>

        <ul className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-label="Course list">
          {visible.map((course) => (
            <li key={course.id}>
              <CourseCard course={course} />
            </li>
          ))}
        </ul>
      </main>
      <SiteFooter />
    </div>
  )
}
