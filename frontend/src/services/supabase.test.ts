import { describe, expect, it } from 'vitest'
import { validateSupabaseBrowserConfig } from './supabase'

const PROJECT = 'ackkdfdwjzvzoukevurp'
const encode = (value: object) => btoa(JSON.stringify(value)).replace(/=/g, '').replace(/\+/g, '-').replace(/\//g, '_')
const keyFor = (ref: string) =>
  `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ iss: 'supabase', ref, role: 'anon' })}.signature`

describe('Supabase browser configuration', () => {
  it('accepts legacy anon and modern publishable keys', () => {
    expect(validateSupabaseBrowserConfig(`https://${PROJECT}.supabase.co`, keyFor(PROJECT))).toMatchObject({ valid: true })
    expect(
      validateSupabaseBrowserConfig(
        `https://${PROJECT}.supabase.co`,
        'sb_publishable_1234567890abcdefghijklmnop',
      ),
    ).toMatchObject({ valid: true })
  })

  it('rejects concatenated, quoted-garbage, and mismatched public keys', () => {
    const key = keyFor(PROJECT)
    expect(validateSupabaseBrowserConfig(`https://${PROJECT}.supabase.co`, `${key}${key}`)).toEqual({
      valid: false,
      reason: 'invalid_public_key',
    })
    expect(validateSupabaseBrowserConfig(`https://${PROJECT}.supabase.co`, `"${key} extra"`)).toEqual({
      valid: false,
      reason: 'invalid_public_key',
    })
    expect(validateSupabaseBrowserConfig(`https://${PROJECT}.supabase.co`, keyFor('otherproject'))).toEqual({
      valid: false,
      reason: 'project_mismatch',
    })
  })
})
