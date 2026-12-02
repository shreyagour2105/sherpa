import {
  API_ROUTES,
  AccountProgressSyncRequestSchema,
  type AccountProgressResponse,
  type AuthSessionResponse,
  type ProgressItemKind,
  type ProgressRecord,
} from '@sherpa/shared'
import { Router, type Request } from 'express'
import type { Deps } from '../deps'
import { requireAuth, requireOwnership, type AuthenticatedRequest } from '../middleware/auth'
import { sendError, validateBody } from '../validation/http'

const AUTHORITATIVE_XP: Record<ProgressItemKind, number> = {
  lesson: 25,
  practice: 20,
  lab: 50,
  assessment: 40,
  project: 100,
}

const KNOWN_COURSE_IDS = new Set(['cad', 'electronics', 'github', 'git', 'matlab'])

function isKnownProgressItem(d: Deps, itemId: string, kind: ProgressItemKind): boolean {
  if (d.content.lessons.has(itemId)) {
    return true
  }
  // Allow structured course-level practice, assessment, and project IDs for the 5 courses.
  const parts = itemId.split(':')
  if (parts.length >= 2 && KNOWN_COURSE_IDS.has(parts[0] ?? '') && (kind === 'practice' || kind === 'assessment' || kind === 'project' || kind === 'lab')) {
    return true
  }
  return false
}

export function accountRoutes(d: Deps): Router {
  const router = Router()
  const path = (route: { path: string }) => route.path.replace(/^\/api/, '')
  const progressByUser = new Map<string, Map<string, ProgressRecord>>()

  const getUserMap = (userId: string) => {
    let map = progressByUser.get(userId)
    if (!map) {
      map = new Map<string, ProgressRecord>()
      progressByUser.set(userId, map)
    }
    return map
  }

  const buildProgressResponse = (userId: string): AccountProgressResponse => {
    const records = Array.from(getUserMap(userId).values())
    const totalXp = records.reduce((sum, r) => sum + r.xp, 0)
    return { userId, totalXp, records }
  }

  router.get(path(API_ROUTES.authSession), (req: Request, res) => {
    const authReq = req as AuthenticatedRequest
    const body: AuthSessionResponse = {
      authenticated: Boolean(authReq.user),
      guest: !authReq.user,
      user: authReq.user ?? null,
      supabaseDiagnostic: {
        status: d.config.supabase.diagnostic,
        ...(d.config.supabase.publicKeyKind ? { keyKind: d.config.supabase.publicKeyKind } : {}),
      },
      ...(d.config.supabase.url && d.config.supabase.anonKey
        ? { supabaseConfig: { url: d.config.supabase.url, anonKey: d.config.supabase.anonKey } }
        : {}),
    }
    res.json(body)
  })

  router.get(path(API_ROUTES.accountProfile), requireAuth, (req: Request, res) => {
    const authReq = req as AuthenticatedRequest
    res.json({ user: authReq.user! })
  })

  router.get(path(API_ROUTES.accountProgress), requireAuth, async (req: Request, res) => {
    const authReq = req as AuthenticatedRequest
    const userId = authReq.user!.id

    if (d.config.supabase.url && d.config.supabase.anonKey && authReq.accessToken) {
      try {
        const base = d.config.supabase.url.replace(/\/+$/, '')
        const resp = await fetch(
          `${base}/rest/v1/user_progress?user_id=eq.${encodeURIComponent(userId)}&select=item_id,kind,xp,completed_at`,
          {
            headers: {
              apikey: d.config.supabase.anonKey,
              Authorization: `Bearer ${authReq.accessToken}`,
            },
          },
        )
        if (resp.ok) {
          const rows = (await resp.json()) as Array<{
            item_id: string
            kind: ProgressItemKind
            xp: number
            completed_at: string
          }>
          const userMap = getUserMap(userId)
          for (const row of rows) {
            if (!userMap.has(row.item_id)) {
              userMap.set(row.item_id, {
                itemId: row.item_id,
                kind: row.kind,
                xp: row.xp,
                completedAt: row.completed_at,
              })
            }
          }
        }
      } catch {
        // Fall back to in-memory store if Supabase REST is temporarily unreachable.
      }
    }

    res.json(buildProgressResponse(userId))
  })

  router.post(
    path(API_ROUTES.accountProgressSync),
    requireAuth,
    validateBody(AccountProgressSyncRequestSchema),
    async (req: Request, res) => {
      const authReq = req as AuthenticatedRequest
      const userId = authReq.user!.id
      const { events } = req.body as { events: ProgressRecord[] }
      const userMap = getUserMap(userId)

      const newRecords: ProgressRecord[] = []
      for (const event of events) {
        if (!isKnownProgressItem(d, event.itemId, event.kind)) {
          sendError(res, 'VALIDATION_FAILED', `Unknown progress item: ${event.itemId}`)
          return
        }
        const maxXp = AUTHORITATIVE_XP[event.kind]
        if (event.xp > maxXp) {
          sendError(res, 'VALIDATION_FAILED', `Invalid XP value for ${event.kind} item ${event.itemId}.`)
          return
        }
        if (userMap.has(event.itemId)) {
          continue
        }
        const record: ProgressRecord = {
          itemId: event.itemId,
          kind: event.kind,
          xp: maxXp,
          completedAt: event.completedAt,
        }
        userMap.set(event.itemId, record)
        newRecords.push(record)
      }

      if (newRecords.length > 0 && d.config.supabase.url && d.config.supabase.anonKey && authReq.accessToken) {
        try {
          const base = d.config.supabase.url.replace(/\/+$/, '')
          await fetch(`${base}/rest/v1/user_progress`, {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Prefer: 'resolution=ignore-duplicates',
              apikey: d.config.supabase.anonKey,
              Authorization: `Bearer ${authReq.accessToken}`,
            },
            body: JSON.stringify(
              newRecords.map((r) => ({
                user_id: userId,
                item_id: r.itemId,
                kind: r.kind,
                xp: r.xp,
                completed_at: r.completedAt,
              })),
            ),
          })
        } catch {
          // Keep in-memory state if Supabase REST is temporarily unreachable.
        }
      }

      res.json(buildProgressResponse(userId))
    },
  )

  router.get('/account/users/:userId/progress', requireAuth, requireOwnership('userId'), (req: Request, res) => {
    const rawUserId = req.params.userId
    const targetUserId = Array.isArray(rawUserId) ? rawUserId[0] ?? '' : rawUserId ?? ''
    res.json(buildProgressResponse(targetUserId))
  })

  return router
}
