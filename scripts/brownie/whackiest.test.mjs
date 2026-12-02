import { existsSync, readFileSync } from 'node:fs'
import path from 'node:path'
import { describe, expect, it } from 'vitest'
import {
  AUTO_END,
  AUTO_START,
  collectRepoSnapshot,
  mergeReadmeContent,
  renderAutoSection,
} from './generate-readme.mjs'
import {
  WHACKIEST_PREFIXES,
  checkStagedSafety,
  classifyDiff,
  isValidWhackiestMessage,
} from './whackiest.mjs'

const ROOT = path.resolve(import.meta.dirname, '..', '..')

describe('Brownie Challenge 1 — wHACKiest commit classifier & automation', () => {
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

  it('handles empty changes and mixed-category commits deterministically', () => {
    expect(classifyDiff([], '').prefix).toBe('checkpoint')
    // Mixed docs + bugfix prioritizes unbreak
    expect(classifyDiff(['docs/guide.md', 'frontend/src/App.tsx'], '+ fix crash').prefix).toBe('unbreak')
    // Mixed schema + CSS prioritizes blueprint
    expect(classifyDiff(['shared/src/schema.ts', 'frontend/src/styles.css'], '+ update schema').prefix).toBe('blueprint')
  })

  it('classifies single-category diffs across all prefixes', () => {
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

  it('enforces staged-diff safety checks against empty commits and secrets', () => {
    expect(checkStagedSafety([], '').ok).toBe(false)
    expect(checkStagedSafety(['backend/.env'], 'KEY=123').ok).toBe(false)
    expect(checkStagedSafety(['src/app.ts'], `+ const key = "${'AKIA'}1234567890ABCDEF"`).ok).toBe(false)
    expect(checkStagedSafety(['src/app.ts'], '+ export const ok = true').ok).toBe(true)
  })

  it('preserves manually authored README content outside auto-generated markers', () => {
    const snap = collectRepoSnapshot()
    const auto = renderAutoSection(snap)
    const manual = `# Custom Intro\n\nHand-written overview.\n\n${AUTO_START}\nold\n${AUTO_END}\n\n## Manual Footer\n\nKeep this.\n`
    const merged = mergeReadmeContent(manual, auto)
    expect(merged).toContain('# Custom Intro')
    expect(merged).toContain('Hand-written overview.')
    expect(merged).toContain('## Manual Footer')
    expect(merged).toContain('Keep this.')
    expect(merged).not.toContain('\nold\n')
    expect(merged).toContain('Sherpa Architecture & Live Repository Snapshot')
  })

  it('includes pre-commit, prepare-commit-msg, commit-msg hooks and loop-safe workflow', () => {
    for (const hook of ['pre-commit', 'prepare-commit-msg', 'commit-msg']) {
      expect(existsSync(path.join(ROOT, '.githooks', hook))).toBe(true)
    }
    const wf = readFileSync(path.join(ROOT, '.github', 'workflows', 'whackiest-commit-readme.yml'), 'utf8')
    expect(wf).toContain('contents: write')
    expect(wf).toContain('[skip ci]')
    expect(wf).toContain('generate-readme.mjs --write')
  })
})
