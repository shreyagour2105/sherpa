import type { SimulatorId } from '@sherpa/shared'
import { Link } from 'react-router-dom'
import { COURSES, STATUS_LABEL } from '../catalogue/courses'

const TOOLS: { simulator: SimulatorId; label: string }[] = [
  { simulator: 'onshape-sim', label: '3D CAD' },
  { simulator: 'digital-electronics-sim', label: 'Digital Electronics' },
  { simulator: 'arduino-sim', label: 'Arduino' },
  { simulator: 'github-sim', label: 'GitHub' },
  { simulator: 'git-sim', label: 'Git' },
  { simulator: 'octave-sim', label: 'MATLAB / Octave' },
]

/** Switches between interactive tools. Tools without a working simulator are shown as unavailable, never as links. */
export function ToolSwitcher({ current }: { current: SimulatorId }) {
  return (
    <div role="group" aria-label="Tool" className="hidden items-center rounded-md border border-[#252923]/15 p-0.5 text-xs md:flex">
      {TOOLS.map(({ simulator, label }) => {
        const course = COURSES.find((c) => c.simulator === simulator)
        const firstLesson = course?.lessonIds[0]
        const active = simulator === current
        if (active) {
          return (
            <span key={simulator} aria-current="true" className="rounded bg-[#252923] px-2.5 py-1 font-medium text-[#F4F2EC]">
              {label}
            </span>
          )
        }
        if (course?.status === 'available' && firstLesson) {
          return (
            <Link key={simulator} to={`/learn/${firstLesson}`} className="rounded px-2.5 py-1 hover:bg-[#F4F2EC]">
              {label}
            </Link>
          )
        }
        return (
          <button
            key={simulator}
            type="button"
            disabled
            className="cursor-not-allowed rounded px-2.5 py-1 text-[#252923]/75"
            title={`${label}: ${course ? STATUS_LABEL[course.status] : 'Upcoming'}`}
          >
            {label} <span className="text-[10px]">· {course ? STATUS_LABEL[course.status].toLowerCase() : 'upcoming'}</span>
          </button>
        )
      })}
    </div>
  )
}
