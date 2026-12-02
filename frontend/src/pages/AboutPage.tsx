import { Link } from 'react-router-dom'
import sourceRegistry from '../../../content/sources/registry.json'
import { SiteFooter, SiteHeader } from '../components/SiteHeader'
import { Ecto } from '../features/ecto/Ecto'

interface SourceRow {
  sourceId: string
  title: string
  url: string
  licence: string
  attribution: string
}

const SOURCES = (sourceRegistry as { sources: SourceRow[] }).sources

export function AboutPage() {
  return (
    <div className="min-h-screen bg-[var(--paper)] text-[var(--ink)]">
      <SiteHeader />
      <main className="mx-auto max-w-3xl px-6 pb-20 pt-6">
        <h1 className="font-serif text-4xl tracking-tight sm:text-5xl">About Sherpa</h1>
        <p className="mt-5 text-lg leading-relaxed text-[var(--ink)]/80">
          Professional engineering software is hard to learn from videos. You pause, hunt for the button, and lose the thread.
          Sherpa is a free alternative: you practise inside a simplified version of the tool while a guide shows you each step and
          waits for you to do it.
        </p>

        <section className="mt-12 flex gap-5" aria-labelledby="ecto">
          <Ecto size={72} mood="pointing" className="shrink-0" />
          <div>
            <h2 id="ecto" className="font-serif text-2xl">
              Ecto is the hand, not a second assistant
            </h2>
            <p className="mt-2 leading-relaxed text-[var(--ink)]/80">
              The ghost cursor and the character are the same guide. Ecto moves to a control, explains why it matters, and hands
              control back to you. It never clicks for you: a step completes only when the simulator confirms you did it.
            </p>
          </div>
        </section>

        <section className="mt-12" aria-labelledby="how">
          <h2 id="how" className="font-serif text-2xl">
            How it’s built
          </h2>
          <dl className="mt-4 grid gap-5 sm:grid-cols-3">
            <div>
              <dt className="font-semibold">AWS Bedrock thinks</dt>
              <dd className="mt-1 text-sm leading-relaxed text-[var(--ink)]/75">
                Generates lessons from source text and answers questions with your current step and simulator state.
              </dd>
            </div>
            <div>
              <dt className="font-semibold">ElevenLabs speaks</dt>
              <dd className="mt-1 text-sm leading-relaxed text-[var(--ink)]/75">
                Narrates each step and turns spoken questions into text and answers back into speech.
              </dd>
            </div>
            <div>
              <dt className="font-semibold">The lesson engine acts</dt>
              <dd className="mt-1 text-sm leading-relaxed text-[var(--ink)]/75">
                Checks every learner action against declarative rules. Nothing AI-generated is ever executed.
              </dd>
            </div>
          </dl>
          <p className="mt-5 text-sm leading-relaxed text-[var(--ink)]/75">
            When an AI or voice service is unavailable, Sherpa uses reviewed offline content and labels it as such, so you always
            know whether an answer is live.
          </p>
        </section>

        <section className="mt-12" aria-labelledby="honest">
          <h2 id="honest" className="font-serif text-2xl">
            What Sherpa is, and isn’t
          </h2>
          <ul className="mt-3 space-y-2 leading-relaxed text-[var(--ink)]/80">
            <li>The simulators are original, simplified practice environments. They aren’t affiliated with, and don’t control, Onshape, GitHub or any other product.</li>
            <li>Every course here can be played in its own practice simulator. A course that’s still being built is labelled as such and never shows a fake lesson.</li>
            <li>There are no accounts. Your progress is saved only in your browser.</li>
            <li>Sherpa is designed for desktop learning. The site works on phones, but the practice workspaces need a laptop-sized screen.</li>
          </ul>
        </section>

        <section className="mt-12" aria-labelledby="sources">
          <h2 id="sources" className="font-serif text-2xl">
            Sources and licences
          </h2>
          <p className="mt-2 text-sm text-[var(--ink)]/75">
            Lesson concepts were checked against these sources. No text, images or assets were copied unless stated.
          </p>
          <ul className="mt-4 divide-y divide-[var(--ink)]/10 rounded-lg border border-[var(--ink)]/15 bg-[var(--surface)]">
            {SOURCES.map((s) => (
              <li key={s.sourceId} className="px-4 py-3 text-sm">
                <a href={s.url} target="_blank" rel="noreferrer" className="font-medium text-[var(--accent-strong)] underline underline-offset-2">
                  {s.title}
                </a>
                <span className="text-[var(--ink)]/75"> · {s.licence}</span>
                <p className="mt-0.5 text-xs text-[var(--ink)]/75">{s.attribution}</p>
              </li>
            ))}
          </ul>
        </section>

        <div className="mt-12 flex flex-wrap gap-3">
          <Link to="/learn/cad-orientation" className="rounded-md bg-[var(--ink)] px-5 py-2.5 font-medium text-[var(--paper)] hover:bg-[var(--ink-hover)]">
            Start learning
          </Link>
          <Link to="/courses" className="rounded-md border border-[var(--ink)]/20 px-5 py-2.5 font-medium hover:bg-[var(--surface)]">
            Explore courses
          </Link>
        </div>
      </main>
      <SiteFooter />
    </div>
  )
}
