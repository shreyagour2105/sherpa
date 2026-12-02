import { API_ROUTES, type HealthResponse } from '@sherpa/shared'
import { Router } from 'express'
import type { Deps } from '../deps'
import { accountRoutes } from './account'
import { githubRoutes } from './github'
import { lessonRoutes } from './lessons'
import { tutorRoutes } from './tutor'
import { voiceRoutes } from './voice'

/** Route table for the shared API contract (shared/src/api.ts). */
export function createApiRouter(d: Deps): Router {
  const router = Router()
  const path = (route: { path: string }) => route.path.replace(/^\/api/, '')

  router.get(path(API_ROUTES.health), (_req, res) => {
    const body: HealthResponse = {
      status: 'ok',
      service: 'sherpa-api',
      version: d.config.version,
      time: new Date().toISOString(),
      integrations: {
        // Honest: reports Bedrock only. A Gemini backup does not count as Bedrock.
        bedrock: d.llm && d.config.llmProvider === 'bedrock' ? 'configured' : 'not_configured',
        elevenlabs: d.voice ? 'configured' : 'not_configured',
      },
      auth: {
        supabase: d.config.supabase.configured ? 'configured' : 'not_configured',
        googleOAuth: d.config.auth.googleOAuthConfigured ? 'configured' : 'not_configured',
      },
      ai: d.ai.snapshot(Boolean(d.llm)),
      instance: d.instance,
    }
    res.json(body)
  })

  router.use(accountRoutes(d))
  router.use(lessonRoutes(d))
  router.use(tutorRoutes(d))
  router.use(voiceRoutes(d))
  router.use(githubRoutes(d))
  return router
}
