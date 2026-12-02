/**
 * Repeatable, idempotent open-educational-resource importer.
 * Fetches approved public documents from content/sources/registry.json,
 * records SHA-256 checksums, and saves untrusted raw text into content/sources/<course>/.
 */
import { createHash } from 'node:crypto'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'

interface RegistryEntry {
  sourceId: string
  title: string
  url: string
  repositoryUrl?: string
  filePath?: string
  revision?: string
  licence: string
  licenceStatus: 'verified' | 'unverified' | 'reference-only'
  usage: 'reference-only' | 'adapted' | 'quoted' | 'link-only'
  checksum?: string
  importedAt?: string
}

interface Registry {
  version: string
  sources: RegistryEntry[]
}

const ROOT = path.resolve(import.meta.dirname, '..', '..')
const REGISTRY_PATH = path.join(ROOT, 'content', 'sources', 'registry.json')

function courseDirForSource(sourceId: string): string {
  if (sourceId.startsWith('github')) return 'github'
  if (sourceId.includes('git')) return 'git'
  if (sourceId.includes('octave') || sourceId.includes('mathjs')) return 'octave'
  return 'cad'
}

export async function importApprovedSources(dryRun = false): Promise<void> {
  const raw = await readFile(REGISTRY_PATH, 'utf8')
  const registry = JSON.parse(raw) as Registry

  for (const entry of registry.sources) {
    if (entry.usage === 'link-only' || entry.licenceStatus === 'unverified') {
      continue
    }
    if (!entry.repositoryUrl || !entry.filePath || !entry.revision) {
      continue
    }
    const repoPath = entry.repositoryUrl.replace('https://github.com/', '')
    const rawUrl = `https://raw.githubusercontent.com/${repoPath}/${entry.revision}/${entry.filePath}`
    const res = await fetch(rawUrl, { signal: AbortSignal.timeout(10_000) })
    if (!res.ok) {
      console.warn(`Skipped ${entry.sourceId}: HTTP ${res.status} from ${rawUrl}`)
      continue
    }
    const text = await res.text()
    const checksum = createHash('sha256').update(text).digest('hex')
    entry.checksum = checksum
    entry.importedAt = new Date().toISOString().slice(0, 10)

    if (!dryRun) {
      const outDir = path.join(ROOT, 'content', 'sources', courseDirForSource(entry.sourceId))
      await mkdir(outDir, { recursive: true })
      const safeName = `${entry.sourceId}.raw.md`
      await writeFile(path.join(outDir, safeName), text, 'utf8')
    }
  }

  if (!dryRun) {
    await writeFile(REGISTRY_PATH, `${JSON.stringify(registry, null, 2)}\n`, 'utf8')
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await importApprovedSources(process.argv.includes('--dry-run'))
}
