import { createHash } from 'node:crypto'

/** Pulls the first top-level JSON object out of a model reply (handles ```json fences / stray prose). */
export function extractJsonObject(text: string): unknown {
  const fenced = text.match(/```(?:json)?\s*([\s\S]*?)```/i)
  const candidate = fenced?.[1] ?? text
  const start = candidate.indexOf('{')
  const end = candidate.lastIndexOf('}')
  if (start === -1 || end <= start) throw new Error('No JSON object found in model output')
  return JSON.parse(candidate.slice(start, end + 1))
}

/**
 * Wraps untrusted text (questions, transcripts, source text, repository content) in a tagged block.
 * Any attempt inside the text to open or close our tags is neutralised.
 */
export function untrusted(tag: string, text: string, maxChars: number): string {
  const clipped = text.length > maxChars ? `${text.slice(0, maxChars)}\n[...truncated]` : text
  const neutral = clipped.replace(/<\/?\s*(untrusted_[a-z_0-9]+|system|instructions?)\b[^>]*>/gi, '[tag removed]')
  return `<untrusted_${tag}>\n${neutral}\n</untrusted_${tag}>`
}

export const sha256 = (s: string | Buffer) => createHash('sha256').update(s).digest('hex')

export const slug = (s: string) =>
  s
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 40) || 'lesson'
