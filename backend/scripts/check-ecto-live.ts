/**
 * Live check for Ecto: sends real questions to the RUNNING backend, one per course simulator,
 * and reports whether each answer came from the live AI or from offline guidance.
 *
 * Unlike the unit tests (which use scripted providers), this exercises the real provider with
 * your own backend/.env. It never reads or prints API keys — it only talks to the local server.
 *
 * Usage: start the app (npm run dev), then in another terminal:
 *   npm run check:ecto-live -w backend
 *   ECTO_URL=http://127.0.0.1:8787 npm run check:ecto-live -w backend
 * Exit code is 0 only when every question got a live answer.
 */
import { readFileSync } from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { HealthResponseSchema, TutorAnswerSchema, type TutorContext } from '@sherpa/shared'

const base = (process.env.ECTO_URL ?? `http://127.0.0.1:${process.env.PORT ?? '8787'}`).replace(/\/$/, '')
const contentDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../content/lessons')

interface LessonFile {
  id: string
  tool: TutorContext['simulator']
  title: string
  steps: { id: string; title: string; narration: string; hint?: string; commonMistake?: string }[]
}

function contextFrom(file: string, stepIndex = 0): TutorContext {
  const lesson = JSON.parse(readFileSync(path.join(contentDir, file), 'utf8')) as LessonFile
  const step = lesson.steps[stepIndex]!
  return {
    lessonId: lesson.id,
    lessonTitle: lesson.title,
    simulator: lesson.tool,
    stepId: step.id,
    stepIndex,
    stepCount: lesson.steps.length,
    stepTitle: step.title,
    stepNarration: step.narration,
    stepHint: step.hint,
    commonMistake: step.commonMistake,
    lessonStatus: 'in_progress',
    simulatorState: {},
    lastAction: null,
    lastValidationFailure: null,
    incorrectAttempts: 0,
  } as TutorContext
}

const CASES: { course: string; file: string; question: string }[] = [
  { course: '3D CAD', file: 'cad-sketch-extrude.json', question: 'Why do I need to sketch before extruding?' },
  { course: 'Digital Electronics', file: 'de-and-gate.json', question: 'Why does an AND gate output 0 when one input is 0?' },
  { course: 'GitHub Essentials', file: 'github/github-first-pr.json', question: 'What is the difference between a fork and a clone?' },
  { course: 'Git Fundamentals', file: 'git/git-add.json', question: 'Why do I need git add before git commit?' },
  { course: 'MATLAB / GNU Octave', file: 'octave/octave-indexing.json', question: 'Why does Octave start indexing at 1?' },
  { course: 'General question', file: 'de-and-gate.json', question: 'What is 2 + 3?' },
]

async function main() {
  let health
  try {
    const res = await fetch(`${base}/api/health`, { signal: AbortSignal.timeout(5000) })
    health = HealthResponseSchema.parse(await res.json())
  } catch {
    console.log(`✗ No Sherpa backend answered at ${base}. Start it with "npm run dev" first.`)
    process.exit(2)
  }
  const here = path.basename(path.resolve(contentDir, '../..'))
  console.log(`Backend: ${base}  (folder "${health.instance?.workspace ?? 'unknown'}", started ${health.instance?.startedAt ?? 'unknown'})`)
  if (health.instance?.workspace && health.instance.workspace !== here) {
    console.log(`! That backend runs from "${health.instance.workspace}", not this checkout ("${here}"). Results describe that backend.`)
  }
  const ai = health.ai
  console.log(`AI: provider ${ai?.provider ?? 'unknown'}, status ${ai?.status ?? 'unknown'}, models ${[ai?.primaryModel, ai?.secondaryModel].filter(Boolean).join(' → ') || 'n/a'}\n`)

  let live = 0
  for (const c of CASES) {
    const started = Date.now()
    try {
      const res = await fetch(`${base}/api/tutor/ask`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ question: c.question, context: contextFrom(c.file) }),
        signal: AbortSignal.timeout(25_000),
      })
      const ms = Date.now() - started
      if (!res.ok) {
        console.log(`✗ ${c.course}: HTTP ${res.status} after ${ms} ms`)
        continue
      }
      const body = TutorAnswerSchema.parse(await res.json())
      const mark = body.source === 'live' ? '✓' : '✗'
      if (body.source === 'live') live++
      console.log(`${mark} ${c.course} — ${body.source} in ${ms} ms${body.notice ? ` [${body.notice.category}]` : ''}`)
      console.log(`    Q: ${c.question}`)
      console.log(`    A: ${body.answer.replace(/\s+/g, ' ').slice(0, 220)}`)
    } catch (e) {
      console.log(`✗ ${c.course}: ${(e as Error).name === 'TimeoutError' ? 'no answer within 25 s' : 'request failed'}`)
    }
  }
  console.log(`\n${live}/${CASES.length} answered by the live AI.`)
  if (live < CASES.length) {
    console.log('Fallback categories above say why (auth_config = key/permissions, model_unavailable = model name, rate_limited = quota).')
    process.exit(1)
  }
}

await main()
