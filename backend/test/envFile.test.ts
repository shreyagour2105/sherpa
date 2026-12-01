import { mkdtempSync, readFileSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import { readEnv, upsertEnv } from '../scripts/envFile'

describe('setup wizard .env writer', () => {
  const dir = () => mkdtempSync(path.join(tmpdir(), 'sherpa-env-'))

  it('fills an empty .env from the template and keeps comments', () => {
    const d = dir()
    writeFileSync(path.join(d, '.env.example'), '# Voice\nELEVENLABS_API_KEY=\nPORT=8787\n')
    writeFileSync(path.join(d, '.env'), '')
    upsertEnv(path.join(d, '.env'), { ELEVENLABS_API_KEY: 'sk_1', LLM_PROVIDER: 'gemini' }, path.join(d, '.env.example'))
    expect(readFileSync(path.join(d, '.env'), 'utf8')).toBe('# Voice\nELEVENLABS_API_KEY=sk_1\nPORT=8787\nLLM_PROVIDER=gemini\n')
  })

  it('replaces existing values exactly once, handles CRLF and commented-out keys', () => {
    const d = dir()
    const f = path.join(d, '.env')
    writeFileSync(f, 'A=1\r\n# B=old\r\nC = x\r\n')
    upsertEnv(f, { A: '2', B: 'new', C: 'y' })
    expect(readEnv(f)).toEqual({ A: '2', B: 'new', C: 'y' })
  })
})
