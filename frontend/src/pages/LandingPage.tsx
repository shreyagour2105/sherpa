import { useReducedMotion } from 'motion/react'
import { useEffect } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { SiteFooter, SiteHeader } from '../components/SiteHeader'
import { STATUS_LABEL, COURSES } from '../features/catalogue/courses'
import { Ecto, type EctoMood } from '../features/ecto/Ecto'

/**
 * Recorded from the real CAD lesson (scripts/record-demo.mjs): ghost cursor,
 * spotlight, the learner's actions and the extruded part. Not an illustration.
 */
function ProductClip() {
  const reduceMotion = useReducedMotion()
  return (
    <figure className="overflow-hidden rounded-xl border border-[#252923]/15 bg-white shadow-[0_24px_60px_-30px_rgba(37,41,35,0.45)]">
      <video
        className="block aspect-[16/10] w-full bg-[#F4F2EC] object-cover"
        src={`${import.meta.env.BASE_URL}media/sherpa-cad-lesson.webm`}
        poster={`${import.meta.env.BASE_URL}media/sherpa-cad-lesson.jpg`}
        autoPlay={!reduceMotion}
        muted
        loop
        playsInline
        controls={Boolean(reduceMotion)}
        aria-label="Recording of the Sherpa CAD lesson: Ecto’s ghost cursor highlights Sketch, the learner draws a rectangle and extrudes it into a solid block."
      />
      <figcaption className="border-t border-[#252923]/10 px-4 py-2.5 text-xs text-[#252923]/70">
        Recorded from the working CAD lesson. The ghost shows; the learner clicks.
      </figcaption>
    </figure>
  )
}

const MOODS: { mood: EctoMood; label: string; note: string }[] = [
  { mood: 'pointing', label: 'Pointing', note: 'Leads the ghost cursor to the next control' },
  { mood: 'talking', label: 'Talking', note: 'Narrates the step; the mouth follows the voice' },
  { mood: 'listening', label: 'Listening', note: 'Hears your spoken question' },
  { mood: 'thinking', label: 'Thinking', note: 'Works out an answer from your step' },
  { mood: 'success', label: 'Success', note: 'You finished the step yourself' },
]

const STEPS = [
  { title: 'Ecto shows you', body: 'The ghost cursor glides to the exact control, the screen dims around it, and Ecto explains why it matters.' },
  { title: 'You do it', body: 'The ghost never clicks for you. The lesson moves on only when the simulator confirms your action.' },
  { title: 'Ask when you’re stuck', body: 'Type or say “why?”. Ecto answers with your current step and what’s on your screen in mind.' },
]

export function LandingPage() {
  const { hash } = useLocation()
  useEffect(() => {
    if (hash) document.getElementById(hash.slice(1))?.scrollIntoView?.({ block: 'start' })
  }, [hash])
  const cad = COURSES.find((c) => c.id === 'cad-fundamentals')
  const others = COURSES.filter((c) => c.id !== 'cad-fundamentals')

  return (
    <div className="min-h-screen bg-[#F4F2EC] text-[#252923]">
      <SiteHeader />

      <main>
        <section className="mx-auto grid max-w-6xl items-center gap-12 px-6 pb-20 pt-8 lg:grid-cols-[0.95fr_1.05fr] lg:pt-14">
          <div>
            <h1 className="font-serif text-5xl leading-[1.04] tracking-tight sm:text-6xl">Stop watching tutorials. Start building.</h1>
            <p className="mt-6 max-w-xl text-lg leading-relaxed text-[#252923]/80">
              Sherpa teaches technical software through hands-on practice. Your personal AI guide, Ecto, points to each control,
              explains it, and waits while you do it yourself.
            </p>
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link
                to="/learn/cad-orientation"
                className="rounded-md bg-[#252923] px-5 py-3 font-medium text-[#F4F2EC] hover:bg-[#3a3f37] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#56764B]"
              >
                Start the 3D CAD course
              </Link>
              <Link to="/courses" className="rounded-md px-4 py-3 font-medium underline-offset-4 hover:underline">
                Explore courses
              </Link>
            </div>
            <p className="mt-4 text-sm text-[#252923]/70">Free · no account · works best on a laptop or desktop</p>
          </div>
          <ProductClip />
        </section>

        <section aria-labelledby="meet-ecto" className="border-y border-[#252923]/10 bg-white">
          <div className="mx-auto grid max-w-6xl gap-10 px-6 py-16 lg:grid-cols-[0.8fr_1.2fr]">
            <div>
              <h2 id="meet-ecto" className="font-serif text-3xl tracking-tight sm:text-4xl">
                Meet Ecto
              </h2>
              <p className="mt-4 leading-relaxed text-[#252923]/80">
                Ecto is the face and voice of the ghost cursor, not a second chatbot. It knows which lesson and step you’re on, what
                you just tried, and where you went wrong.
              </p>
              <p className="mt-3 leading-relaxed text-[#252923]/80">It keeps its personality to one dry line at most. The lesson is the point.</p>
            </div>
            <ul className="grid grid-cols-2 gap-x-6 gap-y-6 sm:grid-cols-3 lg:grid-cols-5">
              {MOODS.map((m) => (
                <li key={m.mood} className="flex flex-col items-start">
                  <Ecto size={56} mood={m.mood} mouth={m.mood === 'talking' ? 0.6 : 0} />
                  <p className="mt-2 text-sm font-semibold">{m.label}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-[#252923]/70">{m.note}</p>
                </li>
              ))}
            </ul>
          </div>
        </section>

        <section id="how-it-works" aria-labelledby="how" className="mx-auto max-w-6xl scroll-mt-6 px-6 py-16">
          <h2 id="how" className="font-serif text-3xl tracking-tight sm:text-4xl">
            How guided learning works
          </h2>
          <ol className="mt-10 grid gap-10 md:grid-cols-3">
            {STEPS.map((step, i) => (
              <li key={step.title} className="border-t border-[#252923]/15 pt-5">
                <span className="font-serif text-3xl text-[#56764B]">{String(i + 1).padStart(2, '0')}</span>
                <h3 className="mt-2 text-lg font-semibold">{step.title}</h3>
                <p className="mt-2 leading-relaxed text-[#252923]/75">{step.body}</p>
              </li>
            ))}
          </ol>
        </section>

        <section aria-labelledby="courses" className="border-y border-[#252923]/10 bg-white">
          <div className="mx-auto grid max-w-6xl gap-10 px-6 py-16 lg:grid-cols-[1fr_1fr]">
            <div>
              <h2 id="courses" className="font-serif text-3xl tracking-tight sm:text-4xl">
                Start with 3D CAD
              </h2>
              {cad && (
                <>
                  <p className="mt-4 leading-relaxed text-[#252923]/80">{cad.description}</p>
                  <ul className="mt-4 space-y-1.5 text-[#252923]/85">
                    {cad.objectives.map((o) => (
                      <li key={o} className="flex gap-2">
                        <span aria-hidden="true" className="text-[#56764B]">
                          —
                        </span>
                        {o}
                      </li>
                    ))}
                  </ul>
                  <Link
                    to={`/courses/${cad.id}`}
                    className="mt-6 inline-block rounded-md bg-[#252923] px-4 py-2.5 font-medium text-[#F4F2EC] hover:bg-[#3a3f37]"
                  >
                    View the CAD course
                  </Link>
                </>
              )}
            </div>
            <div>
              <h3 className="text-sm font-semibold uppercase tracking-wider text-[#252923]/70">More courses</h3>
              <ul className="mt-3 divide-y divide-[#252923]/10 border-y border-[#252923]/10">
                {others.slice(0, 7).map((c) => (
                  <li key={c.id}>
                    <Link to={`/courses/${c.id}`} className="flex items-center justify-between gap-3 py-2.5 hover:text-[#56764B]">
                      <span>{c.title}</span>
                      <span className="text-xs text-[#252923]/75">{STATUS_LABEL[c.status]}</span>
                    </Link>
                  </li>
                ))}
              </ul>
              <Link to="/courses" className="mt-4 inline-block text-sm font-medium text-[#3f5a37] underline-offset-4 hover:underline">
                See all {COURSES.length} courses →
              </Link>
            </div>
          </div>
        </section>

        <section aria-labelledby="generate" className="mx-auto grid max-w-6xl items-center gap-8 px-6 py-16 md:grid-cols-[1.2fr_1fr]">
          <div>
            <h2 id="generate" className="font-serif text-3xl tracking-tight sm:text-4xl">
              Turn a lecture into a lesson
            </h2>
            <p className="mt-4 max-w-xl leading-relaxed text-[#252923]/80">
              Paste a transcript or open educational text. AWS Bedrock drafts the steps, and Sherpa checks each one against what the
              simulator can really do before you can play it. Sources are credited automatically.
            </p>
          </div>
          <div className="md:justify-self-end">
            <Link to="/generate" className="inline-block rounded-md border border-[#252923]/25 bg-white px-5 py-3 font-medium hover:border-[#252923]/60">
              Generate a lesson
            </Link>
          </div>
        </section>

        <section aria-labelledby="access" className="border-t border-[#252923]/10">
          <div className="mx-auto max-w-6xl px-6 py-16">
            <h2 id="access" className="font-serif text-3xl tracking-tight sm:text-4xl">
              Technical education anyone can start
            </h2>
            <dl className="mt-8 grid gap-8 md:grid-cols-4">
              <div>
                <dt className="font-semibold">Free, with no account</dt>
                <dd className="mt-1 text-sm leading-relaxed text-[#252923]/75">No sign-up, no paywall, nothing to install.</dd>
              </div>
              <div>
                <dt className="font-semibold">Captions always on</dt>
                <dd className="mt-1 text-sm leading-relaxed text-[#252923]/75">Every spoken line is also on screen. Voice is optional.</dd>
              </div>
              <div>
                <dt className="font-semibold">Keyboard and reduced motion</dt>
                <dd className="mt-1 text-sm leading-relaxed text-[#252923]/75">Visible focus, screen-reader progress, calmer motion on request.</dd>
              </div>
              <div>
                <dt className="font-semibold">Sources credited</dt>
                <dd className="mt-1 text-sm leading-relaxed text-[#252923]/75">Every lesson names the open material it was checked against.</dd>
              </div>
            </dl>
          </div>
        </section>

        <section className="bg-[#252923] text-[#F4F2EC]">
          <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-6 px-6 py-14">
            <div className="flex items-center gap-4">
              <span className="rounded-full bg-[#F4F2EC] p-2">
                <Ecto size={40} mood="success" />
              </span>
              <p className="font-serif text-3xl tracking-tight">Build your first 3D part today.</p>
            </div>
            <Link
              to="/learn/cad-orientation"
              className="rounded-md bg-[#CEDCC5] px-5 py-3 font-medium text-[#252923] hover:bg-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#CEDCC5]"
            >
              Start learning
            </Link>
          </div>
        </section>
      </main>

      <SiteFooter />
    </div>
  )
}
