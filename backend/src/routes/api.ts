import {
  API_ROUTES,
  GenerateLessonRequestSchema,
  GithubTourRequestSchema,
  TtsRequestSchema,
  TutorAskRequestSchema,
  TutorHintRequestSchema,
  type HealthResponse,
} from '@sherpa/shared'
import { Router } from 'express'
import type { ServerConfig } from '../config'
import { notImplemented, validateBody } from '../validation/http'

/**
 * Route table. Request validation is wired for every endpoint so the
 * contract is enforced today; the AI/voice handlers are owned by Member 1
 * and currently answer 501 NOT_IMPLEMENTED with the standard error body.
 * Replace each `notImplemented(...)` with a handler from `../services`.
 */
export function createApiRouter(config: ServerConfig): Router {
  const router = Router()
  const path = (route: { path: string }) => route.path.replace(/^\/api/, '')

  router.get(path(API_ROUTES.health), (_req, res) => {
    const body: HealthResponse = {
      status: 'ok',
      service: 'sherpa-api',
      version: config.version,
      time: new Date().toISOString(),
      integrations: {
        bedrock: config.integrations.bedrock ? 'configured' : 'not_configured',
        elevenlabs: config.integrations.elevenlabs ? 'configured' : 'not_configured',
      },
    }
    res.json(body)
  })

  router.post(
    path(API_ROUTES.generateLesson),
    validateBody(GenerateLessonRequestSchema),
    notImplemented('Lesson generation (AWS Bedrock)'),
  )
  router.post(path(API_ROUTES.tutorAsk), validateBody(TutorAskRequestSchema), notImplemented('Tutor answers (AWS Bedrock)'))
  router.post(path(API_ROUTES.tutorHint), validateBody(TutorHintRequestSchema), notImplemented('Tutor hints (AWS Bedrock)'))
  router.post(path(API_ROUTES.tts), validateBody(TtsRequestSchema), notImplemented('Text-to-speech (ElevenLabs)'))
  router.post(path(API_ROUTES.stt), notImplemented('Speech-to-text (ElevenLabs)'))
  router.post(path(API_ROUTES.githubTour), validateBody(GithubTourRequestSchema), notImplemented('GitHub repository tour'))

  return router
}
