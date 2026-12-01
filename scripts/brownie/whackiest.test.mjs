import { describe, expect, it } from 'vitest'
import { collectRepoSnapshot, renderPersonalizedReadme } from './generate-readme.mjs'
import { WHACKIEST_PREFIXES, classifyDiff, isValidWhackiestMessage } from './whackiest.mjs'

describe('Brownie Challenge 1 — wHACKiest commit classifier', () => {
  it('supports all nine wHACKiest commit prefixes', () => {
    expect(WHACKIEST_PREFIXES).toEqual([
      'whack',
      'unbreak',
      'polish',
      'brainwave',
      'experiment',
      'blueprint',
      'scribble',
      'tune',
      'checkpoint',
    ])
    for (const prefix of WHACKIEST_PREFIXES) {
      expect(isValidWhackiestMessage(`${prefix}: test commit summary`)).toBe(true)
    }
    expect(isValidWhackiestMessage('feat: invalid prefix')).toBe(false)
  })

  it('classifies diffs into appropriate wHACKiest prefixes', () => {
    expect(classifyDiff(['docs/guide.md'], '+ updated docs').prefix).toBe('scribble')
    expect(classifyDiff(['frontend/src/App.tsx'], '+ fix crash on null state').prefix).toBe('unbreak')
    expect(classifyDiff(['frontend/src/cache.ts'], '+ optimize debounce latency').prefix).toBe('tune')
    expect(classifyDiff(['shared/src/schema.ts'], '+ add contract').prefix).toBe('blueprint')
    expect(classifyDiff(['frontend/src/styles.css'], '+ polish spacing').prefix).toBe('polish')
    expect(classifyDiff(['backend/src/tutor.ts'], '+ bedrock prompt classifier').prefix).toBe('brainwave')
    expect(classifyDiff(['frontend/src/spike.ts'], '+ experiment prototype').prefix).toBe('experiment')
    expect(classifyDiff(['backup/state.json'], '+ checkpoint snapshot').prefix).toBe('checkpoint')
    expect(classifyDiff(['frontend/src/NewFeature.tsx'], '+ export function NewFeature() {}').prefix).toBe('whack')
  })

  it('generates a personalized README from actual repository contents', () => {
    const snap = collectRepoSnapshot()
    const md = renderPersonalizedReadme(snap)
    expect(md).toContain(snap.name)
    expect(md).toContain('Reviewed Interactive Lessons')
    expect(md).toContain('whack:')
  })
})
