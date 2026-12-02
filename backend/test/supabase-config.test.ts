import request from 'supertest'
import { describe, expect, it } from 'vitest'
import { buildDeps, createApp } from '../src/app'
import { loadConfig } from '../src/config'

const PROJECT = 'ackkdfdwjzvzoukevurp'
const encode = (value: object) => Buffer.from(JSON.stringify(value)).toString('base64url')
const makeLegacyKey = (projectRef: string) =>
  `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ iss: 'supabase', ref: projectRef, role: 'anon', iat: 1, exp: 4_102_444_800 })}.signature`
const legacyKey = makeLegacyKey(PROJECT)

describe('Supabase public configuration', () => {
  it('accepts a matching legacy anon key and strips surrounding quotes', () => {
    const config = loadConfig({
      SUPABASE_URL: ` https://${PROJECT}.supabase.co `,
      SUPABASE_ANON_KEY: ` "${legacyKey}" `,
    })
    expect(config.supabase).toMatchObject({
      configured: true,
      publicKeyKind: 'legacy_anon',
      diagnostic: 'configured',
      anonKey: legacyKey,
    })
  })

  it('accepts modern publishable keys without interpreting them as JWTs', () => {
    const config = loadConfig({
      SUPABASE_URL: `https://${PROJECT}.supabase.co`,
      SUPABASE_PUBLISHABLE_KEY: 'sb_publishable_1234567890abcdefghijklmnop',
    })
    expect(config.supabase).toMatchObject({ configured: true, publicKeyKind: 'publishable', diagnostic: 'configured' })
    expect(config.supabase.jwtSecret).toBeUndefined()
  })

  it('rejects concatenated and project-mismatched legacy keys without returning them to clients', async () => {
    const concatenated = loadConfig({
      NODE_ENV: 'test',
      SUPABASE_URL: `https://${PROJECT}.supabase.co`,
      SUPABASE_ANON_KEY: `${legacyKey}${legacyKey}`,
    })
    expect(concatenated.supabase).toMatchObject({ configured: false, diagnostic: 'invalid_public_key' })
    expect(concatenated.supabase.anonKey).toBeUndefined()

    const mismatch = loadConfig({
      SUPABASE_URL: `https://${PROJECT}.supabase.co`,
      SUPABASE_ANON_KEY: makeLegacyKey('otherproject'),
    })
    expect(mismatch.supabase).toMatchObject({ configured: false, diagnostic: 'project_mismatch' })

    const deps = await buildDeps(concatenated)
    const res = await request(createApp(deps)).get('/api/auth/session')
    expect(res.body).toEqual({
      authenticated: false,
      guest: true,
      user: null,
      supabaseDiagnostic: { status: 'invalid_public_key' },
    })
    expect(JSON.stringify(res.body)).not.toContain(legacyKey)
  })
})
