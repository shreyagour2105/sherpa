import { readdir, readFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { parseAndCheckLesson, type Lesson } from '@sherpa/shared'
import {
  AudioManifestSchema,
  CatalogueSchema,
  FaqSchema,
  SourceRegistrySchema,
  type AudioManifest,
  type Course,
  type FaqEntry,
  type SourceRecord,
} from './schemas'

export const DEFAULT_CONTENT_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..', '..', 'content')

/** The reviewed hero lesson per simulator, used as the labelled offline fallback. */
const FALLBACK_LESSON_IDS: Record<string, string> = {
  'onshape-sim': 'cad-sketch-extrude',
  'github-sim': 'github-explore-repo',
  'git-sim': 'git-init',
  'linux-sim': 'linux-navigate',
  'octave-sim': 'octave-command-window',
  'python-sim': 'python-values',
  'c-sim': 'c-compile-run',
  'arduino-sim': 'arduino-blink',
  'kicad-sim': 'kicad-schematic',
  'web-sim': 'web-structure',
  'security-sim': 'sec-sql-injection',
  'blender-sim': 'blender-objects',
  'digital-electronics-sim': 'de-truth-tables',
}

export interface ContentStore {
  dir: string
  lessons: Map<string, Lesson>
  sources: Map<string, SourceRecord>
  courses: Course[]
  faq: FaqEntry[]
  audio: AudioManifest | null
  /** Reviewed lesson returned (labelled `fallback`) when live generation is unavailable. */
  fallbackLesson(tool: string): Lesson | undefined
}

const readJson = async (file: string): Promise<unknown> => JSON.parse(await readFile(file, 'utf8'))

/** Loads and validates all content. Throws (fails startup) on any invalid reviewed content. */
export async function loadContent(dir: string = DEFAULT_CONTENT_DIR): Promise<ContentStore> {
  const lessons = new Map<string, Lesson>()
  const lessonDir = path.join(dir, 'lessons')
  const files = (await readdir(lessonDir, { recursive: true })).filter((f) => f.endsWith('.json')).sort()
  for (const f of files) {
    const result = parseAndCheckLesson(await readJson(path.join(lessonDir, f)))
    if (!result.ok) throw new Error(`${f}:\n${result.issues.map((i) => `  ${i.path}: ${i.message}`).join('\n')}`)
    if (lessons.has(result.lesson.id)) throw new Error(`Duplicate lesson id ${result.lesson.id}`)
    lessons.set(result.lesson.id, result.lesson)
  }

  const registry = SourceRegistrySchema.parse(await readJson(path.join(dir, 'sources', 'registry.json')))
  const sources = new Map(registry.sources.map((s) => [s.sourceId, s]))

  const catalogue = CatalogueSchema.parse(await readJson(path.join(dir, 'catalogue.json')))
  for (const c of catalogue.courses) {
    if (c.status === 'available' && c.lessonIds.length === 0) throw new Error(`Course ${c.id} is "available" but has no lessons`)
    for (const id of c.lessonIds) if (!lessons.has(id)) throw new Error(`Course ${c.id} references missing lesson ${id}`)
  }

  const faq = FaqSchema.parse(await readJson(path.join(dir, 'faq', 'tutor-faq.json'))).entries

  // Absent until `npm run audio:pregen` has been run.
  const audio: AudioManifest | null = await readJson(path.join(dir, 'audio', 'manifest.json'))
    .then((raw) => AudioManifestSchema.parse(raw))
    .catch(() => null)

  return {
    dir,
    lessons,
    sources,
    courses: catalogue.courses,
    faq,
    audio,
    fallbackLesson: (tool) => {
      const preferred = FALLBACK_LESSON_IDS[tool]
      return (preferred ? lessons.get(preferred) : undefined) ?? [...lessons.values()].find((l) => l.tool === tool)
    },
  }
}
