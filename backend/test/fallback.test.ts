import { SIMULATOR_REGISTRY } from '@sherpa/shared'
import { describe, expect, it } from 'vitest'
import { loadContent } from '../src/content/store'

describe('offline fallback lesson', () => {
  it('exists for every registered simulator and belongs to it', async () => {
    const content = await loadContent()
    for (const id of Object.keys(SIMULATOR_REGISTRY)) {
      expect(content.fallbackLesson(id)?.tool, id).toBe(id)
    }
  })
})
