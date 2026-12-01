import {
  API_ROUTES,
  SIMULATOR_REGISTRY,
  TutorAskRequestSchema,
  TutorHintRequestSchema,
  type TutorAnswer,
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
import { generateStructured } from '../services/llm'
import { validateBody, type AppError } from '../validation/http'

const AiAnswerSchema = z.object({ answer: z.string().trim().min(1).max(600), suggestedTarget: z.string().max(80).optional() }).strict()
const AiHintSchema = z.object({ hint: z.string().trim().min(1).max(300), suggestedTarget: z.string().max(80).optional() }).strict()

/**
 * Backend-accepted superset of TutorHintRequest. `reason` is OPTIONAL:
 * "inactivity" hints never call the model. PROPOSAL: add to @sherpa/shared.
 */
export const TutorHintInputSchema = TutorHintRequestSchema.extend({
  reason: z.enum(['inactivity', 'requested', 'mistake']).default('requested'),
}).strict()
type HintInput = z.output<typeof TutorHintInputSchema>

/** At most one AI hint per learner+step in this window, so an idle loop cannot spam Bedrock. */
const AI_HINT_COOLDOWN_MS = 20_000

const targetsFor = (ctx: TutorContext): string[] => SIMULATOR_REGISTRY[ctx.simulator]?.targets.map((t) => t.id) ?? []

export function tutorRoutes(d: Deps): Router {
  const r = Router()
  const path = (route: { path: string }) => route.path.replace(/^\/api/, '')
  const askFlight = new SingleFlight<TutorAnswer>()
  const lastAiHint = new Map<string, number>()

  r.post(path(API_ROUTES.tutorAsk), validateBody(TutorAskRequestSchema), async (req, res) => {
    const input = req.body as TutorAskRequest
    // Identical concurrent questions (double-click, duplicate voice submit) share one model call.
    res.json(await askFlight.run(sha256(JSON.stringify(input)), () => answer(d, input, signalOf(res))))
  })

  r.post(path(API_ROUTES.tutorHint), validateBody(TutorHintInputSchema), async (req: Request, res) => {
    const { context: ctx, reason } = req.body as HintInput
    const step = findLesson(d, ctx.lessonId)?.steps.find((s) => s.id === ctx.stepId)
    const reviewed = (): TutorHintResponse => ({ hint: ctx.stepHint, source: 'fallback', suggestedTarget: step?.target })

    const det = deterministicHint(ctx, step?.target)
    if (det) return void res.json({ hint: det.hint, source: 'fallback', suggestedTarget: det.suggestedTarget } satisfies TutorHintResponse)
    if (reason === 'inactivity' || !d.llm) return void res.json(reviewed())

    const key = `${req.ip}|${ctx.lessonId}|${ctx.stepId}`
    const last = lastAiHint.get(key) ?? 0
    if (Date.now() - last < AI_HINT_COOLDOWN_MS) return void res.json(reviewed())
    lastAiHint.set(key, Date.now())
    if (lastAiHint.size > 5_000) lastAiHint.clear()

    const valid = targetsFor(ctx)
    try {
      const { value } = await generateStructured({
        llm: d.llm,
        system: hintSystemPrompt(valid),
        user: tutorUserPrompt('What should I do next?', ctx),
        schema: AiHintSchema,
        maxTokens: 200,
        signal: signalOf(res),
      })
      res.json({
        hint: value.hint,
        source: 'live',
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

async function answer(d: Deps, input: TutorAskRequest, signal: AbortSignal): Promise<TutorAnswer> {
  const ctx = input.context
  const valid = targetsFor(ctx)
  const keepTarget = (t?: string) => (t && valid.includes(t) ? t : undefined)

  const offline = (): TutorAnswer => {
    const faq = matchFaq(d.content.faq, input.question, ctx.simulator)
    if (faq) return { answer: faq.answer, source: 'fallback', suggestedTarget: keepTarget(faq.suggestedTarget) }
    return {
      answer: `Offline guidance doesn't cover that specific question. For the current step (${ctx.stepTitle}): ${ctx.stepHint}`.slice(0, 2000),
      source: 'fallback',
      suggestedTarget: keepTarget(findLesson(d, ctx.lessonId)?.steps.find((s) => s.id === ctx.stepId)?.target),
    }
  }

  if (!d.llm) return offline()

  const catalogue = d.content.courses.map((c) => `${c.title} [${c.status}]`).join('; ')
  try {
    const { value } = await generateStructured({
      llm: d.llm,
      system: tutorSystemPrompt(valid, catalogue),
      user: tutorUserPrompt(input.question, ctx),
      schema: AiAnswerSchema,
      maxTokens: d.config.bedrock.maxTokensTutor,
      temperature: 0.3,
      signal,
    })
    return { answer: value.answer, source: 'live', suggestedTarget: keepTarget(value.suggestedTarget) }
  } catch (e) {
    if (signal.aborted) throw e // client cancelled or deadline hit: stop, don't do more work
    d.log.warn({ code: (e as AppError).code, message: (e as AppError).message, model: d.llm.modelId }, 'tutor live answer failed; using offline answer')
    return offline()
  }
}
