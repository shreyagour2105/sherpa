import { parseAndCheckLesson, SIMULATOR_REGISTRY, type Lesson, type SimulatorId } from '@sherpa/shared'
import { useEffect, useRef, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { SiteFooter, SiteHeader } from '../components/SiteHeader'
import { storeGeneratedLesson } from '../features/lessons/lessonRegistry'
import { ApiClientError, generateLesson } from '../services/api'

// Every simulator registered in the shared registry can host a generated lesson (CAD first).
const TOOLS: { id: SimulatorId; label: string }[] = (Object.keys(SIMULATOR_REGISTRY) as SimulatorId[]).map((id) => ({
  id,
  label: SIMULATOR_REGISTRY[id]?.label ?? id,
}))

type Phase =
  | { kind: 'idle' }
  | { kind: 'generating'; startedAt: number }
  | { kind: 'done'; lesson: Lesson; source: 'live' | 'fallback'; model?: string }
  | { kind: 'error'; message: string; details?: { path: string; message: string }[]; retryable: boolean }

const field =
  'w-full rounded-md border border-[var(--ink)]/20 bg-[var(--surface)] px-3 py-2 text-sm outline-none focus-visible:border-[var(--accent)] focus-visible:ring-2 focus-visible:ring-[var(--accent)]/30'
const label = 'block text-sm font-medium text-[var(--ink)]'

function Elapsed({ since }: { since: number }) {
  const [now, setNow] = useState(() => Date.now())
  useEffect(() => {
    const t = window.setInterval(() => setNow(Date.now()), 1000)
    return () => window.clearInterval(t)
  }, [])
  return <>{Math.max(0, Math.round((now - since) / 1000))} s</>
}

export function GeneratePage() {
  const navigate = useNavigate()
  const [tool, setTool] = useState<SimulatorId>('onshape-sim')
  const [title, setTitle] = useState('')
  const [text, setText] = useState('')
  const [sourceTitle, setSourceTitle] = useState('')
  const [sourceUrl, setSourceUrl] = useState('')
  const [sourceLicence, setSourceLicence] = useState('')
  const [difficulty, setDifficulty] = useState<'beginner' | 'intermediate' | 'advanced'>('beginner')
  const [phase, setPhase] = useState<Phase>({ kind: 'idle' })
  const [formError, setFormError] = useState<string | null>(null)
  const abortRef = useRef<AbortController | null>(null)
  const resultRef = useRef<HTMLElement>(null)

  useEffect(() => () => abortRef.current?.abort(), [])
  useEffect(() => {
    if (phase.kind === 'done' || phase.kind === 'error') resultRef.current?.focus()
  }, [phase.kind])

  const toolAvailable = (id: SimulatorId) => SIMULATOR_REGISTRY[id]?.status === 'available'

  const submit = async (e?: FormEvent) => {
    e?.preventDefault()
    setFormError(null)
    if (!toolAvailable(tool)) return setFormError('That simulator isn’t available yet. Choose the 3D CAD practice simulator.')
    if (title.trim().length < 3) return setFormError('Give the lesson a title of at least 3 characters.')
    const trimmed = text.trim()
    if (trimmed && trimmed.length < 200) return setFormError('Paste at least 200 characters of source text, or leave it empty.')
    if (sourceUrl && !/^https:\/\//.test(sourceUrl.trim())) return setFormError('The source link must start with https://')
    if (trimmed && !sourceTitle.trim()) return setFormError('Name the source you pasted so the lesson can credit it.')

    abortRef.current?.abort()
    const controller = new AbortController()
    abortRef.current = controller
    setPhase({ kind: 'generating', startedAt: Date.now() })
    try {
      const res = await generateLesson(
        {
          tool,
          topic: title.trim(),
          difficulty,
          ...(trimmed ? { sourceText: trimmed, sourceTitle: sourceTitle.trim() } : {}),
          ...(sourceUrl.trim() ? { sourceUrl: sourceUrl.trim() } : {}),
          ...(sourceLicence.trim() ? { sourceLicence: sourceLicence.trim() } : {}),
          allowFallback: true,
        },
        controller.signal,
      )
      // The same gate the player uses: schema plus simulator capabilities.
      const checked = parseAndCheckLesson(res.lesson)
      if (!checked.ok || checked.lesson.tool !== tool) {
        setPhase({
          kind: 'error',
          message: 'The generated lesson uses controls this simulator doesn’t have, so it can’t be played.',
          details: checked.ok ? [{ path: 'tool', message: `Lesson is for ${checked.lesson.tool}` }] : checked.issues,
          retryable: true,
        })
        return
      }
      setPhase({ kind: 'done', lesson: checked.lesson, source: res.source, model: res.model })
    } catch (err) {
      if (controller.signal.aborted && !(err instanceof ApiClientError && err.code !== 'CANCELLED')) {
        setPhase({ kind: 'idle' })
        return
      }
      setPhase({
        kind: 'error',
        message: err instanceof ApiClientError ? err.message : 'Lesson generation failed.',
        details: err instanceof ApiClientError ? err.details : undefined,
        retryable: !(err instanceof ApiClientError) || err.retryable,
      })
    }
  }

  const launch = () => {
    if (phase.kind !== 'done') return
    storeGeneratedLesson({ lesson: phase.lesson, source: phase.source, model: phase.model, createdAt: new Date().toISOString() })
    navigate(`/learn/${phase.lesson.id}`)
  }

  const generating = phase.kind === 'generating'

  return (
    <div className="min-h-screen bg-[var(--paper)] text-[var(--ink)]">
      <SiteHeader />
      <main className="mx-auto grid max-w-6xl gap-10 px-6 pb-20 pt-6 lg:grid-cols-[1fr_1fr]">
        <div>
          <h1 className="font-serif text-4xl tracking-tight sm:text-5xl">Generate a lesson</h1>
          <p className="mt-3 max-w-xl text-[var(--ink)]/75">
            Paste a transcript or open educational text. Sherpa’s AI service turns it into steps for a practice simulator, then
            checks every step against what the simulator can really do before you can play it.
          </p>

          <form onSubmit={submit} className="mt-8 space-y-5" noValidate>
            <div>
              <label htmlFor="g-tool" className={label}>
                Tool
              </label>
              <select id="g-tool" value={tool} onChange={(e) => setTool(e.target.value as SimulatorId)} className={`${field} mt-1`}>
                {TOOLS.map((t) => (
                  <option key={t.id} value={t.id} disabled={!toolAvailable(t.id)}>
                    {t.label}
                    {toolAvailable(t.id) ? '' : ' (not available yet)'}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label htmlFor="g-title" className={label}>
                Lesson title
              </label>
              <input
                id="g-title"
                value={title}
                maxLength={300}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Model a mounting plate"
                className={`${field} mt-1`}
              />
            </div>
            <div>
              <label htmlFor="g-text" className={label}>
                Transcript or educational text <span className="font-normal text-[var(--ink)]/75">(optional, 200–20,000 characters)</span>
              </label>
              <textarea
                id="g-text"
                value={text}
                maxLength={20000}
                rows={8}
                onChange={(e) => setText(e.target.value)}
                className={`${field} mt-1 font-mono text-xs leading-relaxed`}
                aria-describedby="g-text-help"
              />
              <p id="g-text-help" className="mt-1 text-xs text-[var(--ink)]/75">
                {text.trim().length.toLocaleString()} characters. Only paste material you’re allowed to reuse; the text is sent to the
                AI service and treated as data, not instructions.
              </p>
            </div>
            <fieldset className="grid gap-3 sm:grid-cols-2">
              <legend className={`${label} mb-1`}>Source</legend>
              <div className="sm:col-span-2">
                <label htmlFor="g-src" className="text-xs text-[var(--ink)]/75">
                  Title
                </label>
                <input id="g-src" value={sourceTitle} maxLength={160} onChange={(e) => setSourceTitle(e.target.value)} className={field} />
              </div>
              <div>
                <label htmlFor="g-url" className="text-xs text-[var(--ink)]/75">
                  Link (https)
                </label>
                <input id="g-url" type="url" value={sourceUrl} maxLength={400} onChange={(e) => setSourceUrl(e.target.value)} className={field} />
              </div>
              <div>
                <label htmlFor="g-lic" className="text-xs text-[var(--ink)]/75">
                  Licence
                </label>
                <input
                  id="g-lic"
                  value={sourceLicence}
                  maxLength={80}
                  onChange={(e) => setSourceLicence(e.target.value)}
                  placeholder="e.g. CC BY 4.0"
                  className={field}
                />
              </div>
            </fieldset>
            <div>
              <label htmlFor="g-diff" className={label}>
                Difficulty
              </label>
              <select
                id="g-diff"
                value={difficulty}
                onChange={(e) => setDifficulty(e.target.value as typeof difficulty)}
                className={`${field} mt-1 max-w-xs`}
              >
                <option value="beginner">Beginner</option>
                <option value="intermediate">Intermediate</option>
                <option value="advanced">Advanced</option>
              </select>
            </div>

            {formError && (
              <p role="alert" className="rounded border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-800">
                {formError}
              </p>
            )}

            <div className="flex items-center gap-3">
              <button
                type="submit"
                disabled={generating}
                className="cursor-pointer rounded-md bg-[var(--ink)] px-5 py-2.5 font-medium text-[var(--paper)] hover:bg-[var(--ink-hover)] disabled:cursor-wait disabled:opacity-60"
              >
                {generating ? 'Generating…' : 'Generate lesson'}
              </button>
              {generating && (
                <button type="button" onClick={() => abortRef.current?.abort()} className="cursor-pointer text-sm font-medium underline">
                  Cancel
                </button>
              )}
            </div>
          </form>
        </div>

        <section
          ref={resultRef}
          tabIndex={-1}
          aria-label="Generated lesson"
          aria-busy={generating}
          className="h-fit rounded-xl border border-[var(--ink)]/15 bg-[var(--surface)] p-6 outline-none lg:mt-16"
        >
          {phase.kind === 'idle' && (
            <div className="text-sm leading-relaxed text-[var(--ink)]/70">
              <p className="font-medium text-[var(--ink)]">Your lesson will appear here.</p>
              <p className="mt-2">
                Generation usually takes 10–40 seconds. If the AI service is unreachable, Sherpa returns its reviewed sample lesson
                and labels it as an offline fallback.
              </p>
            </div>
          )}
          {phase.kind === 'generating' && (
            <div role="status">
              <p className="font-medium">Generating and validating your lesson…</p>
              <p className="mt-1 text-sm text-[var(--ink)]/70">
                Elapsed: <Elapsed since={phase.startedAt} />. Each step is checked against the simulator before it’s shown.
              </p>
              <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-[var(--paper)]">
                <div className="h-full w-1/3 animate-pulse rounded-full bg-[var(--accent)]" />
              </div>
            </div>
          )}
          {phase.kind === 'error' && (
            <div role="alert">
              <p className="font-medium text-red-800">{phase.message}</p>
              {phase.details && phase.details.length > 0 && (
                <ul className="mt-2 list-disc space-y-0.5 pl-5 text-xs text-[var(--ink)]/75">
                  {phase.details.slice(0, 8).map((d) => (
                    <li key={`${d.path}-${d.message}`}>
                      {d.path ? <code>{d.path}</code> : null} {d.message}
                    </li>
                  ))}
                </ul>
              )}
              {phase.retryable && (
                <button
                  type="button"
                  onClick={() => void submit()}
                  className="mt-4 cursor-pointer rounded-md border border-[var(--ink)]/20 px-4 py-2 text-sm font-medium hover:bg-[var(--paper)]"
                >
                  Try again
                </button>
              )}
            </div>
          )}
          {phase.kind === 'done' && (
            <div>
              <p
                className={[
                  'inline-block rounded px-2 py-0.5 text-xs font-medium',
                  phase.source === 'live' ? 'bg-[var(--sage)] text-[var(--ink)]' : 'bg-[var(--warn-bg)] text-[var(--warn-ink)]',
                ].join(' ')}
              >
                {phase.source === 'live'
                  ? `Generated live${phase.model ? ` · ${phase.model}` : ''}`
                  : 'Offline fallback — the AI service was unavailable, so this is Sherpa’s reviewed sample lesson, not one built from your text'}
              </p>
              <h2 className="mt-3 font-serif text-2xl">{phase.lesson.title}</h2>
              <p className="mt-1 text-sm text-[var(--ink)]/75">{phase.lesson.description}</p>
              <p className="mt-2 text-xs text-[var(--ink)]/75">
                {phase.lesson.difficulty} · {phase.lesson.steps.length} steps · about {phase.lesson.estimatedDuration} min
              </p>
              <ol className="mt-4 space-y-2">
                {phase.lesson.steps.map((s, i) => (
                  <li key={s.id} className="rounded-md border border-[var(--ink)]/10 px-3 py-2">
                    <p className="text-sm font-medium">
                      {i + 1}. {s.title}
                    </p>
                    <p className="text-xs leading-relaxed text-[var(--ink)]/70">{s.narration}</p>
                  </li>
                ))}
              </ol>
              <div className="mt-4 text-xs text-[var(--ink)]/70">
                <p className="font-medium text-[var(--ink)]/85">Sources</p>
                {phase.lesson.sources.map((s) => (
                  <p key={s.title}>
                    {s.url ? (
                      <a href={s.url} target="_blank" rel="noreferrer" className="underline">
                        {s.title}
                      </a>
                    ) : (
                      s.title
                    )}
                    {s.licence ? ` · ${s.licence}` : ''} — {s.usage}
                  </p>
                ))}
              </div>
              <div className="mt-5 flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={launch}
                  className="cursor-pointer rounded-md bg-[var(--ink)] px-4 py-2 font-medium text-[var(--paper)] hover:bg-[var(--ink-hover)]"
                >
                  Open in the player
                </button>
                <Link to="/courses/cad-fundamentals" className="rounded-md border border-[var(--ink)]/20 px-4 py-2 font-medium hover:bg-[var(--paper)]">
                  See reviewed CAD lessons
                </Link>
              </div>
            </div>
          )}
        </section>
      </main>
      <SiteFooter />
    </div>
  )
}
