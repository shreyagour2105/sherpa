import {
  API_ROUTES,
  SIMULATOR_REGISTRY,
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
import { deterministicHint } from '../services/hints'
import { generateStructured } from '../services/llm'
import { validateBody, type AppError } from '../validation/http'

const AiAnswerSchema = z.object({
  answer: z.string().trim().min(1).max(1200),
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
    const subjectKey = subjectKeyOf(req)
    // Identical concurrent questions (double-click, duplicate voice submit) share one model call.
    res.json(await askFlight.run(sha256(JSON.stringify(input)), () => answer(d, input, subjectKey, signalOf(res))))
  })

  r.post(path(API_ROUTES.tutorHint), validateBody(TutorHintInputSchema), async (req: Request, res) => {
    const { context: ctx, reason } = req.body as HintInput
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

async function answer(d: Deps, input: TutorAskRequest, subjectKey: string, signal: AbortSignal): Promise<TutorAnswer> {
  const ctx = input.context
  const valid = targetsFor(ctx)
  const keepTarget = (t?: string) => (t && valid.includes(t) ? t : undefined)
  const stepTarget = findLesson(d, ctx.lessonId)?.steps.find((s) => s.id === ctx.stepId)?.target
  const safeHistory = sanitizeTutorHistory(input.history)

  const offline = (unavailableReason = false): TutorAnswer => {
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
      origin: res.canAnswerOffline && !unavailableReason ? 'offline_reviewed' : res.canAnswerOffline ? 'offline_reviewed' : 'unavailable_fallback',
      suggestedTarget: keepTarget(res.suggestedTarget),
    }
  }

  // Never send assessment/challenge override attempts to the LLM in challenge/assessment labs.
  if (isChallengeOrAssessmentContext(ctx) && isAssessmentOverrideAttempt(input.question)) {
    return offline()
  }

  if (!d.llm) return offline()

  const catalogue = d.content.courses.map((c) => `${c.title} [${c.status}]`).join('; ')
  try {
    d.budget?.checkAndConsume(subjectKey, d.config.bedrock.maxTokensTutor)
    const { value, attempts, latencyMs, provider, isFallbackProvider } = await generateStructured({
      llm: d.llm,
      system: tutorSystemPrompt(valid, catalogue),
      user: tutorUserPrompt(input.question, ctx, safeHistory),
      schema: AiAnswerSchema,
      maxTokens: d.config.bedrock.maxTokensTutor,
      temperature: 0.3,
      signal,
    })
    const activeProvider = provider ?? d.config.llmProvider
    const origin: TutorAnswerOrigin = isFallbackProvider ? 'fallback_provider' : activeProvider === 'gemini' ? 'live_gemini' : 'live_bedrock'
    d.log.info({ provider: activeProvider, model: d.llm.modelId, latencyMs, attempts, source: 'live', origin }, 'tutor live answer ok')
    return { answer: value.answer, source: 'live', origin, suggestedTarget: keepTarget(value.suggestedTarget) }
  } catch (e) {
    if (signal.aborted) throw e // client cancelled or deadline hit: stop, don't do more work
    const err = e as AppError
    d.log.warn(
      {
        provider: d.config.llmProvider,
        model: d.llm.modelId,
        code: err.code,
        message: err.message,
        ...(err.details ? { validationIssues: err.details } : {}),
      },
      'tutor live answer failed; using offline answer',
    )
    return offline(true)
  }
}
