import {
  ASSESSMENT_HINT_OFF,
  ASSESSMENT_NO_MATCH,
  assessmentGuard,
  trustedAssessmentMode,
  API_ROUTES,
  troubleshootAnswer,
  SIMULATOR_REGISTRY,
  type AiFallbackCategory,
  type AiNotice,
  TutorAskRequestSchema,
  TutorHintRequestSchema,
  isAssessmentOverrideAttempt,
  isChallengeOrAssessmentContext,
  resolveOfflineEctoResponse,
  sanitizeTutorHistory,
  type TutorAnswer,
  type TutorAnswerOrigin,
  type TutorAskRequest,
  type TutorContext,
  type TutorHintResponse,
} from '@sherpa/shared'
import { Router, type Request } from 'express'
import { z } from 'zod'
import { findLesson, type Deps } from '../deps'
import { SingleFlight } from '../lib/singleFlight'
import { sha256 } from '../lib/text'
import { signalOf } from '../middleware'
import { hintSystemPrompt, tutorSystemPrompt, tutorUserPrompt } from '../prompts'
import { matchFaq } from '../services/faq'
import { deterministicHint } from '../services/hints'
import { Budget, NOTICE_TEXT, categoryOf } from '../services/aiReliability'
import { generateStructured } from '../services/llm'
import { validateBody, type AppError } from '../validation/http'

const AiAnswerSchema = z.object({
  answer: z.string().trim().min(1).max(1800),
  suggestedTarget: z.string().max(80).nullish().transform((v) => v ?? undefined),
})
const AiHintSchema = z.object({
  hint: z.string().trim().min(1).max(300),
  suggestedTarget: z.string().max(80).nullish().transform((v) => v ?? undefined),
})

/**
 * Backend-accepted superset of TutorHintRequest. `reason` is OPTIONAL:
 * "inactivity" hints never call the model. PROPOSAL: add to @sherpa/shared.
 */
export const TutorHintInputSchema = TutorHintRequestSchema.extend({
  reason: z.enum(['inactivity', 'requested', 'mistake']).default('requested'),
}).strict()
type HintInput = z.output<typeof TutorHintInputSchema>

/** At most one AI hint per learner+step in this window, so an idle loop cannot spam the LLM. */
const AI_HINT_COOLDOWN_MS = 20_000

const targetsFor = (ctx: TutorContext): string[] => SIMULATOR_REGISTRY[ctx.simulator]?.targets.map((t) => t.id) ?? []

/** Modular subject key: uses authenticated user id when present, otherwise marks guest IP explicitly as non-authenticated. */
function subjectKeyOf(req: Request): string {
  const authUserId = (req as Request & { user?: { id?: string } }).user?.id
  return authUserId ? `user:${authUserId}` : `guest:${req.ip || 'unknown'}`
}

export function tutorRoutes(d: Deps): Router {
  const r = Router()
  const path = (route: { path: string }) => route.path.replace(/^\/api/, '')
  const askFlight = new SingleFlight<TutorAnswer>()
  const lastAiHint = new Map<string, number>()

  r.post(path(API_ROUTES.tutorAsk), validateBody(TutorAskRequestSchema), async (req, res) => {
    const input = req.body as TutorAskRequest
    // The server derives assessment status from the activity id; a client flag can only add restrictions.
    const mode = trustedAssessmentMode(input.context.lessonId) ?? input.context.assessmentMode
    if (mode) return void res.json(assessmentAnswer(d, { ...input, context: { ...input.context, assessmentMode: mode } }))
    const subjectKey = subjectKeyOf(req)
    // Identical concurrent questions (double-click, duplicate voice submit) share one model call.
    res.json(await askFlight.run(sha256(JSON.stringify(input)), () => answer(d, input, subjectKey, signalOf(res))))
  })

  r.post(path(API_ROUTES.tutorHint), validateBody(TutorHintInputSchema), async (req: Request, res) => {
    const { context: ctx, reason } = req.body as HintInput
    // Independent assessments never get hints, from the model or from reviewed lesson text.
    if (trustedAssessmentMode(ctx.lessonId) ?? ctx.assessmentMode) return void res.json({ hint: ASSESSMENT_HINT_OFF, source: 'fallback' } satisfies TutorHintResponse)
    const step = findLesson(d, ctx.lessonId)?.steps.find((s) => s.id === ctx.stepId)
    const reviewed = (): TutorHintResponse => ({
      hint: ctx.stepHint,
      source: 'fallback',
      origin: 'offline_reviewed',
      suggestedTarget: step?.target,
    })

    const det = deterministicHint(ctx, step?.target)
    if (det) {
      return void res.json({
        hint: det.hint,
        source: 'fallback',
        origin: 'offline_reviewed',
        suggestedTarget: det.suggestedTarget,
      } satisfies TutorHintResponse)
    }
    if (reason === 'inactivity' || !d.llm) return void res.json(reviewed())

    const key = `${subjectKeyOf(req)}|${ctx.lessonId}|${ctx.stepId}`
    const last = lastAiHint.get(key) ?? 0
    if (Date.now() - last < AI_HINT_COOLDOWN_MS) return void res.json(reviewed())
    lastAiHint.set(key, Date.now())
    if (lastAiHint.size > 5_000) lastAiHint.clear()

    const valid = targetsFor(ctx)
    try {
      d.budget?.checkAndConsume(subjectKeyOf(req), 200)
      const { value, provider, isFallbackProvider } = await generateStructured({
        llm: d.llm,
        system: hintSystemPrompt(valid),
        user: tutorUserPrompt('What should I do next?', ctx),
        schema: AiHintSchema,
        maxTokens: 200,
        signal: signalOf(res),
        budget: new Budget(d.config.ai.tutorBudgetMs),
      })
      const origin: TutorAnswerOrigin = isFallbackProvider
        ? 'fallback_provider'
        : (provider ?? d.config.llmProvider) === 'gemini'
          ? 'live_gemini'
          : 'live_bedrock'
      res.json({
        hint: value.hint,
        source: 'live',
        origin,
        suggestedTarget: value.suggestedTarget && valid.includes(value.suggestedTarget) ? value.suggestedTarget : undefined,
      } satisfies TutorHintResponse)
    } catch (e) {
      if (signalOf(res).aborted) throw e
      d.log.warn({ code: (e as AppError).code }, 'AI hint failed; using reviewed hint')
      res.json(reviewed())
    }
  })

  return r
}

/**
 * Challenge labs and final projects: no model call and no step text. Only reviewed answers about
 * interface controls and technical errors are returned, and never a pointer to the next control.
 */
function assessmentAnswer(d: Deps, input: TutorAskRequest): TutorAnswer {
  const refusal = assessmentGuard(input.question)
  if (refusal) return { answer: refusal, source: 'fallback' }
  const faq = matchFaq(d.content.faq, input.question, input.context.simulator)
  if (faq) return { answer: faq.answer, source: 'fallback' }
  const trouble = troubleshootAnswer(input.question, { ...input.context, stepTitle: '', stepNarration: '', stepHint: '', commonMistake: '' })
  return { answer: trouble ?? ASSESSMENT_NO_MATCH, source: 'fallback' }
}

/** Learner-facing notice for a fallback answer. */
export function noticeFor(category: AiFallbackCategory, offlineAnswerAvailable: boolean, retryAfterMs?: number): AiNotice {
  const t = NOTICE_TEXT[category]
  return {
    category,
    message: t.message,
    retryable: t.retryable,
    ...(retryAfterMs && retryAfterMs >= 1000 ? { retryAfterSeconds: Math.min(3600, Math.ceil(retryAfterMs / 1000)) } : {}),
    offlineAnswerAvailable,
  }
}

async function answer(d: Deps, input: TutorAskRequest, subjectKey: string, signal: AbortSignal): Promise<TutorAnswer> {
  const ctx = input.context
  const valid = targetsFor(ctx)
  const keepTarget = (t?: string) => (t && valid.includes(t) ? t : undefined)
  const stepTarget = findLesson(d, ctx.lessonId)?.steps.find((s) => s.id === ctx.stepId)?.target
  const safeHistory = sanitizeTutorHistory(input.history)

  const offline = (category: AiFallbackCategory, retryAfterMs?: number): TutorAnswer => {
    const res = resolveOfflineEctoResponse({
      question: input.question,
      context: ctx,
      history: safeHistory,
      faqEntries: d.content.faq,
      lessons: d.content.lessons.values(),
      stepTarget,
    })
    return {
      answer: res.answer.slice(0, 2000),
      source: 'fallback',
      origin: res.canAnswerOffline ? 'offline_reviewed' : 'unavailable_fallback',
      suggestedTarget: keepTarget(res.suggestedTarget),
      notice: noticeFor(category, res.canAnswerOffline, retryAfterMs),
    }
  }

  // Never send assessment/challenge override attempts to the LLM in challenge/assessment labs.
  if (isChallengeOrAssessmentContext(ctx) && isAssessmentOverrideAttempt(input.question)) {
    return offline('not_configured')
  }

  if (!d.llm) return offline('not_configured')

  const catalogue = d.content.courses.map((c) => `${c.title} [${c.status}]`).join('; ')
  const detail = input.detail ?? 'brief'
  // One budget for every attempt (provider retries, secondary model, validation retry). It ends before the
  // HTTP deadline, so a slow provider always yields a labelled fallback instead of an error page.
  const budget = new Budget(d.config.ai.tutorBudgetMs)
  try {
    d.budget?.checkAndConsume(subjectKey, d.config.bedrock.maxTokensTutor)
    const { value, attempts, latencyMs, provider, isFallbackProvider } = await generateStructured({
      llm: d.llm,
      system: tutorSystemPrompt(valid, catalogue, detail),
      user: tutorUserPrompt(input.question, ctx, safeHistory),
      schema: AiAnswerSchema,
      maxTokens: detail === 'detailed' ? Math.max(d.config.bedrock.maxTokensTutor, 900) : d.config.bedrock.maxTokensTutor,
      temperature: 0.3,
      signal,
      budget,
    })
    const activeProvider = provider ?? d.config.llmProvider
    const origin: TutorAnswerOrigin = isFallbackProvider ? 'fallback_provider' : activeProvider === 'gemini' ? 'live_gemini' : 'live_bedrock'
    d.log.info({ provider: activeProvider, model: d.llm.modelId, latencyMs, attempts, source: 'live', origin }, 'tutor live answer ok')
    return { answer: value.answer.slice(0, 2000), source: 'live', origin, suggestedTarget: keepTarget(value.suggestedTarget) }
  } catch (e) {
    if (signal.aborted) throw e // client cancelled or deadline hit: stop, don't do more work
    const err = e as AppError
    const category = categoryOf(e)
    d.log.warn(
      {
        provider: d.config.llmProvider,
        model: d.llm.modelId,
        code: err.code,
        category,
        httpStatus: err.ai?.httpStatus,
        ...(err.details ? { validationIssues: err.details } : {}),
      },
      'tutor live answer failed; using offline answer',
    )
    return offline(category, err.ai?.retryAfterMs)
  }
}
