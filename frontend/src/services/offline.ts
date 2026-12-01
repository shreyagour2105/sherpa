import { ASSESSMENT_HINT_OFF, ASSESSMENT_NO_MATCH, assessmentGuard, noAnswerText, recommendLessons, troubleshootAnswer, type AiNotice, type GenerateLessonResponse, type SimulatorId, type TutorAnswer, type TutorContext, type TutorHintResponse } from '@sherpa/shared'
import faqFile from '../../../content/faq/tutor-faq.json'
import { REVIEWED_LESSON_IDS, findLesson } from '../features/lessons/lessonRegistry'

function* reviewedLessons() {
  for (const id of REVIEWED_LESSON_IDS) {
    const f = findLesson(id)
    if (f.kind === 'reviewed') yield f.lesson
  }
}

/**
 * Client-side copy of the backend's offline behaviour, used only when the
 * Sherpa server itself can't be reached (static preview, server down mid-demo).
 * Same reviewed content, same matching rule, always labelled `fallback`.
 */

interface FaqEntry {
  id: string
  simulators: SimulatorId[]
  keywordGroups: string[][]
  answer: string
}

const FAQ = (faqFile as { entries: FaqEntry[] }).entries

const norm = (s: string) => ` ${s.toLowerCase().replace(/[^a-z0-9\s-]/g, ' ').replace(/\s+/g, ' ')} `

/** Mirrors backend/src/services/faq.ts matchFaq. */
export function matchFaq(question: string, simulator: SimulatorId): FaqEntry | undefined {
  const q = norm(question)
  let best: { e: FaqEntry; score: number } | undefined
  for (const e of FAQ) {
    if (!e.simulators.includes(simulator)) continue
    const hit = e.keywordGroups.every((group) => group.some((k) => q.includes(norm(k).trimEnd())))
    if (hit && (!best || e.keywordGroups.length > best.score)) best = { e, score: e.keywordGroups.length }
  }
  return best?.e
}

const STEP_HELP = /\b(next|step|stuck|hint|what should i do|what do i do|help me with this)\b/i

/** Shown when the browser can't reach the Sherpa server at all. */
const networkNotice = (offlineAnswerAvailable: boolean): AiNotice => ({
  category: 'network',
  message: 'Sherpa’s server can’t be reached, so live AI is unavailable. Your question and progress are safe.',
  retryable: true,
  offlineAnswerAvailable,
})

/**
 * Same rules as the server's offline path: a reviewed answer only when one fits the question, the step
 * hint only for "what do I do next?" questions, and otherwise an honest "no offline answer".
 */
export function offlineAnswer(question: string, ctx: TutorContext): TutorAnswer {
  if (ctx.assessmentMode) {
    // Same rule as the server: explain controls and errors, never the task.
    const refusal = assessmentGuard(question)
    if (refusal) return { answer: refusal, source: 'fallback' }
    const faq = matchFaq(question, ctx.simulator)
    if (faq) return { answer: faq.answer, source: 'fallback' }
    const trouble = troubleshootAnswer(question, { ...ctx, stepTitle: '', stepNarration: '', stepHint: '', commonMistake: '' })
    return { answer: trouble ?? ASSESSMENT_NO_MATCH, source: 'fallback' }
  }
  const faq = matchFaq(question, ctx.simulator)
  if (faq) return { answer: faq.answer, source: 'fallback', notice: networkNotice(true) }
  const trouble = troubleshootAnswer(question, ctx)
  if (trouble) return { answer: trouble, source: 'fallback', notice: networkNotice(true) }
  if (STEP_HELP.test(question)) {
    return { answer: `For the current step (${ctx.stepTitle}): ${ctx.stepHint}`.slice(0, 2000), source: 'fallback', notice: networkNotice(true) }
  }
  return {
    answer: noAnswerText(recommendLessons(question, reviewedLessons(), ctx.simulator, ctx.lessonId), 'try again when the connection is back'),
    source: 'fallback',
    notice: networkNotice(false),
  }
}

export function offlineHint(ctx: TutorContext): TutorHintResponse {
  if (ctx.assessmentMode) return { hint: ASSESSMENT_HINT_OFF, source: 'fallback' }
  return {
    hint: ctx.lastAction && !ctx.lastAction.ok && ctx.lastAction.message ? ctx.lastAction.message : ctx.incorrectAttempts >= 1 ? ctx.commonMistake : ctx.stepHint,
    source: 'fallback',
  }
}

/** The reviewed sample lesson the backend also falls back to. */
export function offlineLesson(tool: SimulatorId): GenerateLessonResponse | null {
  if (tool !== 'onshape-sim') return null
  const found = findLesson('cad-sketch-extrude')
  return found.kind === 'missing' ? null : { lesson: found.lesson, source: 'fallback' }
}
