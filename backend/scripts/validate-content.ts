/** Validates every lesson (schema + simulator capabilities), sources, catalogue and FAQ. Exit 1 on any problem. */
import { loadContent } from '../src/content/store'

try {
  const c = await loadContent()
  console.log(`✓ ${c.lessons.size} lessons, ${c.sources.size} sources, ${c.courses.length} courses, ${c.faq.length} reviewed answers`)
  for (const l of c.lessons.values()) console.log(`  - ${l.id}: ${l.steps.length} steps, ~${l.estimatedDuration} min`)
  console.log(`  narration audio: ${c.audio ? `${Object.keys(c.audio.clips).length} clips` : 'not pre-generated yet'}`)
} catch (e) {
  console.error(`✗ ${(e as Error).message}`)
  process.exit(1)
}
