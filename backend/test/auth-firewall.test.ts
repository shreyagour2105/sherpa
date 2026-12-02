import { SignJWT } from 'jose'
import request from 'supertest'
import { beforeAll, describe, expect, it } from 'vitest'
import { buildDeps, createApp } from '../src/app'
import { loadConfig } from '../src/config'
import type { Deps } from '../src/deps'

const TEST_SECRET = 'test-supabase-jwt-secret-must-be-at-least-32-chars'
const TEST_ISSUER = 'https://example.supabase.co/auth/v1'

async function signTestJwt(payload: Record<string, unknown>, expiresIn: string | number = '1h', secret = TEST_SECRET) {
  return new SignJWT(payload)
    .setProtectedHeader({ alg: 'HS256' })
    .setIssuer(TEST_ISSUER)
    .setAudience('authenticated')
    .setIssuedAt()
    .setExpirationTime(expiresIn)
    .sign(new TextEncoder().encode(secret))
}

describe('authentication firewall and security headers', () => {
  let app: ReturnType<typeof createApp>
  let deps: Deps

  beforeAll(async () => {
    const config = loadConfig({
      NODE_ENV: 'test',
      SUPABASE_URL: 'https://example.supabase.co',
      SUPABASE_JWT_SECRET: TEST_SECRET,
    })
    deps = await buildDeps(config)
    app = createApp(deps)
  })

  it('includes security headers on API responses', async () => {
    const res = await request(app).get('/api/health')
    expect(res.status).toBe(200)
    expect(res.headers['x-content-type-options']).toBe('nosniff')
    expect(res.headers['x-frame-options']).toBe('DENY')
    expect(res.headers['referrer-policy']).toBe('strict-origin-when-cross-origin')
    expect(res.headers['permissions-policy']).toContain('microphone=(self)')
    expect(res.headers['cross-origin-opener-policy']).toBe('same-origin-allow-popups')
  })

  it('returns guest session when unauthenticated on /api/auth/session', async () => {
    const res = await request(app).get('/api/auth/session')
    expect(res.status).toBe(200)
    expect(res.body).toEqual({
      authenticated: false,
      guest: true,
      user: null,
      supabaseDiagnostic: { status: 'missing' },
    })
  })

  it('rejects unauthenticated, forged, and expired tokens on protected routes with 401', async () => {
    const unauth = await request(app).get('/api/account/profile')
    expect(unauth.status).toBe(401)
    expect(unauth.body.error.code).toBe('UNAUTHORIZED')

    const forged = await signTestJwt({ sub: 'user-alice', email: 'alice@example.com' }, '1h', 'wrong-secret-0000000000000000000000000')
    const forgedRes = await request(app).get('/api/account/progress').set('Authorization', `Bearer ${forged}`)
    expect(forgedRes.status).toBe(401)
    expect(forgedRes.body.error.code).toBe('UNAUTHORIZED')

    const expired = await signTestJwt({ sub: 'user-alice', email: 'alice@example.com' }, '-10s')
    const expiredRes = await request(app).get('/api/account/profile').set('Authorization', `Bearer ${expired}`)
    expect(expiredRes.status).toBe(401)
    expect(expiredRes.body.error.code).toBe('UNAUTHORIZED')
  })

  it('rejects a correctly signed token with the wrong audience', async () => {
    const token = await new SignJWT({ sub: 'user-alice', email: 'alice@example.com' })
      .setProtectedHeader({ alg: 'HS256' })
      .setIssuer(TEST_ISSUER)
      .setAudience('another-service')
      .setIssuedAt()
      .setExpirationTime('1h')
      .sign(new TextEncoder().encode(TEST_SECRET))
    const res = await request(app).get('/api/account/profile').set('Authorization', `Bearer ${token}`)
    expect(res.status).toBe(401)
    expect(res.body.error.code).toBe('UNAUTHORIZED')
  })

  it('enforces user ownership (403 on cross-account access)', async () => {
    const aliceToken = await signTestJwt({
      sub: 'user-alice',
      email: 'alice@example.com',
      app_metadata: { provider: 'google' },
      user_metadata: { full_name: 'Alice Engineer' },
    })

    const ownRes = await request(app).get('/api/account/users/user-alice/progress').set('Authorization', `Bearer ${aliceToken}`)
    expect(ownRes.status).toBe(200)
    expect(ownRes.body.userId).toBe('user-alice')

    const crossRes = await request(app).get('/api/account/users/user-bob/progress').set('Authorization', `Bearer ${aliceToken}`)
    expect(crossRes.status).toBe(403)
    expect(crossRes.body.error.code).toBe('FORBIDDEN')
  })

  it('rejects XP tampering, unknown itemIds, and deduplicates progress events', async () => {
    const lessonId = deps.content.lessons.keys().next().value
    expect(lessonId).toBeTruthy()

    const token = await signTestJwt({ sub: 'user-xp-test', email: 'xp@example.com' })

    const tamperedXp = await request(app)
      .post('/api/account/progress')
      .set('Authorization', `Bearer ${token}`)
      .send({
        events: [{ itemId: lessonId, kind: 'lesson', xp: 500, completedAt: '2026-12-01T12:00:00.000Z' }],
      })
    expect(tamperedXp.status).toBe(422)
    expect(tamperedXp.body.error.code).toBe('VALIDATION_FAILED')

    const unknownItem = await request(app)
      .post('/api/account/progress')
      .set('Authorization', `Bearer ${token}`)
      .send({
        events: [{ itemId: 'nonexistent-lesson-999', kind: 'lesson', xp: 25, completedAt: '2026-12-01T12:00:00.000Z' }],
      })
    expect(unknownItem.status).toBe(422)

    const firstSync = await request(app)
      .post('/api/account/progress')
      .set('Authorization', `Bearer ${token}`)
      .send({
        events: [{ itemId: lessonId, kind: 'lesson', xp: 25, completedAt: '2026-12-01T12:00:00.000Z' }],
      })
    expect(firstSync.status).toBe(200)
    expect(firstSync.body.totalXp).toBe(25)

    // Duplicate submission must not award extra XP.
    const dupSync = await request(app)
      .post('/api/account/progress')
      .set('Authorization', `Bearer ${token}`)
      .send({
        events: [{ itemId: lessonId, kind: 'lesson', xp: 25, completedAt: '2026-12-01T12:05:00.000Z' }],
      })
    expect(dupSync.status).toBe(200)
    expect(dupSync.body.totalXp).toBe(25)
    expect(dupSync.body.records).toHaveLength(1)
  })
})
