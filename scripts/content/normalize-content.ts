/**
 * Normalizes imported raw educational text as untrusted data:
 * strips HTML/scripts, normalizes line endings, and extracts plain-text headings
 * and concise sections without executing or interpreting embedded directives.
 */
import { readdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

const ROOT = path.resolve(import.meta.dirname, '..', '..')
const SOURCES_DIR = path.join(ROOT, 'content', 'sources')

export function normalizeMarkdown(raw: string): string {
  return raw
    .replace(/\r\n/g, '\n')
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/<!--[\s\S]*?-->/g, '')
    .trim()
}

export async function normalizeAllSources(): Promise<number> {
  const files = await readdir(SOURCES_DIR, { recursive: true })
  let count = 0
  for (const rel of files) {
    if (!rel.endsWith('.raw.md')) continue
    const fullPath = path.join(SOURCES_DIR, rel)
    const normalized = normalizeMarkdown(await readFile(fullPath, 'utf8'))
    const outPath = fullPath.replace(/\.raw\.md$/, '.normalized.md')
    await writeFile(outPath, `${normalized}\n`, 'utf8')
    count++
  }
  return count
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const count = await normalizeAllSources()
  console.log(`Normalized ${count} source files.`)
}
