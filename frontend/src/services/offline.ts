import {
  ASSESSMENT_HINT_OFF,
  ASSESSMENT_NO_MATCH,
  assessmentGuard,
  troubleshootAnswer,
  matchFaq as sharedMatchFaq,
  resolveOfflineEctoResponse,
  type AiNotice,
  type FaqEntryLike,
  type GenerateLessonResponse,
  type SimulatorId,
  type TutorAnswer,
  type TutorContext,
  type TutorHintResponse,
  type TutorHistoryTurn,
} from '@sherpa/shared'
import faqFile from '../../../content/faq/tutor-faq.json'
import { REVIEWED_LESSONS, findLesson } from '../features/lessons/lessonRegistry'

/**
 * Client-side copy of the backend's offline behaviour, used only when the
 * Sherpa server itself can't be reached (static preview, server down mid-demo).
 * Same reviewed content, same matching rule, always labelled `fallback`.
 */

const FAQ = (faqFile as { entries: FaqEntryLike[] }).entries

/** Mirrors backend/src/services/faq.ts matchFaq via @sherpa/shared. */
export function matchFaq(question: string, simulator: SimulatorId): FaqEntryLike | undefined {
  return sharedMatchFaq(FAQ, question, simulator)
}

/** Shown when the browser can't reach the Sherpa server at all. */
const networkNotice = (offlineAnswerAvailable: boolean): AiNotice => ({
  category: 'network',
  message: 'Sherpa’s server can’t be reached, so live AI is unavailable. Your question and progress are safe.',
  retryable: true,
  offlineAnswerAvailable,
})

export function offlineAnswer(question: string, ctx: TutorContext, history?: readonly TutorHistoryTurn[]): TutorAnswer {
  if (ctx.assessmentMode) {
    // Same rule as the server: explain controls and errors, never the task.
    const refusal = assessmentGuard(question)
    if (refusal) return { answer: refusal, source: 'fallback' }
    const faq = matchFaq(question, ctx.simulator)
    if (faq) return { answer: faq.answer, source: 'fallback' }
    const trouble = troubleshootAnswer(question, { ...ctx, stepTitle: '', stepNarration: '', stepHint: '', commonMistake: '' })
    return { answer: trouble ?? ASSESSMENT_NO_MATCH, source: 'fallback' }
  }
  const found = findLesson(ctx.lessonId)
  const stepTarget = found.kind !== 'missing' ? found.lesson.steps.find((s) => s.id === ctx.stepId)?.target : undefined
  const res = resolveOfflineEctoResponse({
    question,
    context: ctx,
    history,
    faqEntries: FAQ,
    lessons: REVIEWED_LESSONS,
    stepTarget,
  })
  return {
    answer: res.answer,
    source: 'fallback',
    origin: res.canAnswerOffline ? 'offline_reviewed' : 'unavailable_fallback',
    ...(res.suggestedTarget ? { suggestedTarget: res.suggestedTarget } : {}),
    notice: networkNotice(res.canAnswerOffline),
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
