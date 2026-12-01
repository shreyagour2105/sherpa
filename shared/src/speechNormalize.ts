/**
 * Normalizes tutor answers and lesson narration for natural text-to-speech playback.
 * Strips raw Markdown, summarizes long code blocks, and expands common math/tech symbols.
 */

const ACRONYMS: ReadonlyArray<readonly [RegExp, string]> = [
  [/\bCAD\b/g, 'C A D'],
  [/\bCLI\b/g, 'C L I'],
  [/\bAPI\b/g, 'A P I'],
  [/\bUI\b/g, 'U I'],
  [/\bPRs\b/g, 'pull requests'],
  [/\bPR\b/g, 'pull request'],
  [/\bXOR\b/g, 'exclusive OR'],
  [/\bXNOR\b/g, 'exclusive NOR'],
  [/\bGUI\b/g, 'G U I'],
  [/\bHTML\b/g, 'H T M L'],
  [/\bCSS\b/g, 'C S S'],
  [/\bJSON\b/g, 'J S O N'],
  [/\bURL\b/g, 'U R L'],
]

export function normalizeForSpeech(raw: string): string {
  let text = raw.trim()
  if (!text) return ''

  // Replace fenced code blocks with a spoken reference instead of reading syntax aloud.
  text = text.replace(/```[\s\S]*?```/g, ' See the code example in chat. ')

  // Strip Markdown links [label](url) -> label
  text = text.replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')

  // Strip headings, blockquotes, list bullets, emphasis, inline backticks
  text = text
    .replace(/^\s{0,3}#{1,6}\s+/gm, '')
    .replace(/^\s*>\s?/gm, '')
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/_([^_]+)_/g, '$1')

  // Expand common Git/math/unit notation
  text = text
    .replace(/HEAD~(\d+)/g, 'HEAD tilde $1')
    .replace(/(\d+)\s*[×x]\s*(\d+)\s*mm\b/gi, '$1 by $2 millimetres')
    .replace(/(\d+)\s*mm\b/gi, '$1 millimetres')
    .replace(/\^2\b/g, ' squared')
    .replace(/\^3\b/g, ' cubed')
    .replace(/\s*<=\s*/g, ' less than or equal to ')
    .replace(/\s*>=\s*/g, ' greater than or equal to ')
    .replace(/\s*!=\s*/g, ' not equal to ')
    .replace(/\s*&&\s*/g, ' AND ')
    .replace(/\s*\|\|\s*/g, ' OR ')
    .replace(/(\d)\s*\+\s*(\d)/g, '$1 plus $2')
    .replace(/(\d)\s*-\s*(\d)/g, '$1 minus $2')
    .replace(/(\d)\s*\*\s*(\d)/g, '$1 times $2')
    .replace(/(\d)\s*\/\s*(\d)/g, '$1 divided by $2')
    .replace(/(\d)\s*=\s*(\d)/g, '$1 equals $2')

  for (const [pattern, replacement] of ACRONYMS) {
    text = text.replace(pattern, replacement)
  }

  return text.replace(/\s+/g, ' ').trim()
}
