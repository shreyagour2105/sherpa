import type { SimulatorId } from './lesson'
import type { TutorContext } from './tutor'

/**
 * Deterministic offline helpers shared by the backend and the browser so both give the same
 * answers when live AI is unavailable. Both only reuse reviewed lesson text; nothing is invented.
 */

const TROUBLE = /\b(why|wrong|error|incorrect|fail|failed|failing|didn'?t work|doesn'?t work|not working|mistake|broken|problem|rejected)\b/i

/**
 * Troubleshooting from the learner's last failed action: what went wrong (the simulator's own
 * validation message), the lesson's common mistake, and how to recover. Null when there's nothing to explain.
 */
export function troubleshootAnswer(question: string, ctx: TutorContext): string | null {
  if (!TROUBLE.test(question)) return null
  const failure = (ctx.lastAction && !ctx.lastAction.ok ? ctx.lastAction.message : undefined) ?? ctx.lastValidationFailure ?? undefined
  if (!failure) return null
  const parts = [`Your last action didn’t pass: ${failure.replace(/\.?\s*$/, '.')}`]
  if (ctx.commonMistake) parts.push(`A common cause at this step: ${ctx.commonMistake.replace(/\.?\s*$/, '.')}`)
  parts.push(`To recover: ${ctx.stepHint.replace(/\.?\s*$/, '.')}`)
  return parts.join(' ').slice(0, 1800)
}

const STOP = new Set(
  'a an and are as at be by can do does for from how i in is it me my of on or so the this to was what when where which who why will with you your use using about make get'.split(' '),
)

function words(s: string): string[] {
  return s
    .toLowerCase()
    .replace(/[^a-z0-9\s]/g, ' ')
    .split(/\s+/)
    .filter((w) => w.length > 2 && !STOP.has(w))
    .map((w) => w.replace(/(ing|es|s)$/, ''))
}

export interface RecommendableLesson {
  id: string
  title: string
  description: string
  tool: SimulatorId
}

/** Lessons for the same tool whose title or description shares meaningful words with the question. */
export function recommendLessons(question: string, lessons: Iterable<RecommendableLesson>, simulator: SimulatorId, currentLessonId?: string, limit = 2): RecommendableLesson[] {
  const q = new Set(words(question))
  if (q.size === 0) return []
  const scored: { l: RecommendableLesson; score: number }[] = []
  for (const l of lessons) {
    if (l.tool !== simulator || l.id === currentLessonId) continue
    const titleWords = words(l.title)
    const descWords = words(l.description)
    const score = titleWords.filter((w) => q.has(w)).length * 2 + descWords.filter((w) => q.has(w)).length
    if (score >= 2) scored.push({ l, score })
  }
  return scored
    .sort((a, b) => b.score - a.score || a.l.title.localeCompare(b.l.title))
    .slice(0, limit)
    .map((s) => s.l)
}

export const NO_OFFLINE_ANSWER = 'I don’t have a reviewed offline answer to that question, and I won’t guess.'

/** The honest "no answer" text, with lessons that cover the topic when there are any. */
export function noAnswerText(recommended: readonly RecommendableLesson[], whenBack: string): string {
  const rec = recommended.length ? ` These lessons cover it: ${recommended.map((l) => `“${l.title}”`).join(' and ')}.` : ''
  return `${NO_OFFLINE_ANSWER}${rec} Your question is kept — ${whenBack}, or click Hint for help with the current step.`
}
