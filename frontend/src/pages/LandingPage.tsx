import { motion, useReducedMotion } from 'motion/react'
import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { SiteFooter, SiteHeader } from '../components/SiteHeader'
import { CourseCard } from '../features/catalogue/CourseCard'
import { COURSES } from '../features/catalogue/courses'
import { Ecto } from '../features/ecto/Ecto'

const DEMO_STAGES = [
  { tool: 0, caption: 'Every part starts as a flat sketch. Click Sketch.' },
  { tool: 1, caption: 'Pick Rectangle and drag out a 60 × 40 mm profile.' },
  { tool: 2, caption: 'Now Extrude it 20 mm into a solid.' },
] as const

const TOOLS = ['Sketch', 'Rectangle', 'Extrude']

/** Looping illustration of the CAD lesson: decorative, so hidden from assistive tech. */
function HeroDemo() {
  const reduceMotion = useReducedMotion()
  const [stage, setStage] = useState(reduceMotion ? 2 : 0)

  useEffect(() => {
    if (reduceMotion) return
    const timer = window.setInterval(() => setStage((s) => (s + 1) % DEMO_STAGES.length), 2600)
    return () => window.clearInterval(timer)
  }, [reduceMotion])

  const current = DEMO_STAGES[stage]
  const extruded = stage === 2

  return (
    <div aria-hidden="true" className="relative rounded-xl border border-[#252923]/15 bg-white shadow-[0_1px_0_rgba(37,41,35,0.06)]">
      <div className="flex items-center gap-1 border-b border-[#252923]/10 px-3 py-2">
        {TOOLS.map((tool, i) => (
          <span
            key={tool}
            className={[
              'rounded px-2.5 py-1 text-xs transition-colors',
              i === current.tool ? 'bg-[#CEDCC5] text-[#252923] ring-2 ring-[#56764B]' : 'text-[#252923]/70',
            ].join(' ')}
          >
            {tool}
          </span>
        ))}
        <span className="ml-auto hidden text-[10px] uppercase tracking-wider text-[#252923]/60 sm:inline">Practice simulator</span>
      </div>

      <div className="relative h-56 overflow-hidden bg-[#F4F2EC]/60 sm:h-64">
        {/* sketch grid */}
        <svg className="absolute inset-0 h-full w-full" preserveAspectRatio="none">
          <defs>
            <pattern id="hero-grid" width="24" height="24" patternUnits="userSpaceOnUse">
              <path d="M24 0H0V24" fill="none" stroke="#252923" strokeOpacity="0.06" />
            </pattern>
          </defs>
          <rect width="100%" height="100%" fill="url(#hero-grid)" />
        </svg>
        {/* the part: a rectangle that becomes a block */}
        <svg viewBox="0 0 240 160" className="absolute inset-0 m-auto h-40 w-60">
          <motion.g initial={false} animate={{ opacity: stage >= 1 ? 1 : 0.25 }}>
            <motion.path
              initial={false}
              animate={{ d: extruded ? 'M60 100 L130 125 L190 95 L120 70 Z' : 'M60 110 L130 135 L190 105 L120 80 Z' }}
              fill={extruded ? '#CEDCC5' : 'none'}
              stroke="#252923"
              strokeWidth={1.5}
              strokeDasharray={stage === 0 ? '4 4' : '0'}
            />
          </motion.g>
          <motion.g initial={false} animate={{ opacity: extruded ? 1 : 0 }} transition={{ duration: 0.5 }}>
            <path d="M60 100 L60 110 L130 135 L130 125 Z" fill="#a9bf9d" stroke="#252923" strokeWidth={1.5} />
            <path d="M130 125 L130 135 L190 105 L190 95 Z" fill="#8ea982" stroke="#252923" strokeWidth={1.5} />
            <path d="M60 100 L60 60 L130 85 L130 125 Z" fill="#b9cdae" stroke="#252923" strokeWidth={1.5} />
            <path d="M130 125 L130 85 L190 55 L190 95 Z" fill="#9db592" stroke="#252923" strokeWidth={1.5} />
            <path d="M60 60 L130 85 L190 55 L120 30 Z" fill="#CEDCC5" stroke="#252923" strokeWidth={1.5} />
          </motion.g>
        </svg>
        {/* ghost cursor heading for the active tool */}
        <motion.svg
          width={20}
          height={24}
          viewBox="0 0 22 26"
          className="absolute"
          initial={false}
          animate={{ left: `${14 + current.tool * 18}%`, top: stage === 1 ? '46%' : '8%' }}
          transition={{ type: 'spring', stiffness: 120, damping: 18 }}
        >
          <path
            d="M2 2 L2 21 L7.2 16.4 L10.6 24 L14 22.5 L10.7 15 L18 15 Z"
            fill="rgb(255 255 255 / 0.85)"
            stroke="#252923"
            strokeWidth={1.6}
            strokeLinejoin="round"
          />
        </motion.svg>
      </div>

      <div className="flex items-center gap-3 border-t border-[#252923]/10 px-4 py-3">
        <Ecto size={34} talking={!reduceMotion} emotion={extruded ? 'celebrating' : 'encouraging'} />
        <p className="text-sm text-[#252923]">{current.caption}</p>
      </div>
    </div>
  )
}

const STEPS = [
  {
    title: 'Ecto shows you',
    body: 'A ghost cursor glides to the exact control, the rest of the screen dims, and Ecto explains the step out loud.',
  },
  {
    title: 'You do it yourself',
    body: 'The ghost never clicks for you. The lesson moves on only when the simulator confirms you did the step.',
  },
  {
    title: 'Stuck? Ask why',
    body: 'Type or say your question. Ecto answers with your current step and what is on your screen in mind.',
  },
]

export function LandingPage() {
  const featured = COURSES.slice(0, 3)

  return (
    <div className="min-h-screen bg-[#F4F2EC] text-[#252923]">
      <SiteHeader />

      <main>
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-6 pb-20 pt-10 lg:grid-cols-[1.05fr_1fr] lg:pt-16">
          <div>
            <p className="text-sm font-medium text-[#56764B]">Free interactive engineering lessons</p>
            <h1 className="mt-4 font-serif text-5xl leading-[1.05] tracking-tight sm:text-6xl">
              Stop watching tutorials. Let Ecto show you.
            </h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-[#252923]/80">
              Sherpa puts you inside a simplified version of the tool. Ecto points at the control, explains it, and waits
              for you to do it yourself.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                to="/lessons/cad-sketch-extrude"
                className="rounded-md bg-[#252923] px-5 py-3 font-medium text-[#F4F2EC] hover:bg-[#3a3f37] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#56764B]"
              >
                Build your first 3D part
              </Link>
              <Link to="/courses" className="rounded-md px-4 py-3 font-medium text-[#252923] underline-offset-4 hover:underline">
                Browse all 12 courses
              </Link>
            </div>
            <p className="mt-4 text-sm text-[#252923]/70">About 6 minutes · no account needed</p>
          </div>
          <HeroDemo />
        </section>

        <section id="how-it-works" className="border-y border-[#252923]/10 bg-white">
          <div className="mx-auto max-w-6xl px-6 py-16">
            <h2 className="font-serif text-3xl tracking-tight sm:text-4xl">Learning by doing, one control at a time</h2>
            <ol className="mt-10 grid gap-10 md:grid-cols-3">
              {STEPS.map((step, i) => (
                <li key={step.title}>
                  <span className="font-serif text-4xl text-[#56764B]">{String(i + 1).padStart(2, '0')}</span>
                  <h3 className="mt-3 text-lg font-semibold">{step.title}</h3>
                  <p className="mt-2 leading-relaxed text-[#252923]/75">{step.body}</p>
                </li>
              ))}
            </ol>
          </div>
        </section>

        <section className="mx-auto max-w-6xl px-6 py-16">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <h2 className="font-serif text-3xl tracking-tight sm:text-4xl">Start with CAD. More tools are on the way.</h2>
            <Link to="/courses" className="text-sm font-medium text-[#56764B] underline-offset-4 hover:underline">
              See all 12 courses
            </Link>
          </div>
          <ul className="mt-8 grid gap-4 md:grid-cols-3">
            {featured.map((course) => (
              <li key={course.id}>
                <CourseCard course={course} />
              </li>
            ))}
          </ul>
        </section>

        <section className="mx-auto max-w-6xl px-6 pb-20">
          <dl className="grid gap-8 border-t border-[#252923]/10 pt-10 md:grid-cols-3">
            <div>
              <dt className="font-semibold">Free, with no account</dt>
              <dd className="mt-1 text-[#252923]/75">Open the lesson and start. Nothing to install or sign up for.</dd>
            </div>
            <div>
              <dt className="font-semibold">Sources credited</dt>
              <dd className="mt-1 text-[#252923]/75">Every lesson names the open course material it was built from.</dd>
            </div>
            <div>
              <dt className="font-semibold">Progress stays with you</dt>
              <dd className="mt-1 text-[#252923]/75">Your place in each lesson is saved in this browser only.</dd>
            </div>
          </dl>
        </section>
      </main>

      <SiteFooter />
    </div>
  )
}
