import { API_ROUTES, GithubTourRequestSchema, type GithubTourRequest, type GithubTourResponse } from '@sherpa/shared'
import { Router } from 'express'
import { z } from 'zod'
import type { Deps } from '../deps'
import { untrusted } from '../lib/text'
import { signalOf } from '../middleware'
import { tourSystemPrompt } from '../prompts'
import type { RepoSnapshot } from '../services/github'
import { generateStructured } from '../services/llm'
import { AppError, validateBody } from '../validation/http'

type Stop = GithubTourResponse['stops'][number]
const AiTourSchema = z
  .object({
    stops: z
      .array(z.object({ path: z.string().max(300), title: z.string().min(1).max(120), explanation: z.string().min(1).max(800) }).strict())
      .min(1)
      .max(12),
  })
  .strict()

const CACHE_TTL_MS = 60 * 60 * 1000

/** No-AI tour from file names alone; used when Bedrock is unavailable. */
export function heuristicStops(s: RepoSnapshot): Stop[] {
  const stops: Stop[] = []
  const add = (p: string | undefined, title: string, explanation: string) => {
    if (p && !stops.some((x) => x.path === p)) stops.push({ path: p, title, explanation })
  }
  const pick = (re: RegExp) => s.files.find((f) => re.test(f))
  add(pick(/^readme(\.\w+)?$/i), 'Start with the README', 'The README explains what the project is and how to use it.')
  add(
    pick(/^(package\.json|pyproject\.toml|setup\.py|Cargo\.toml|go\.mod|pom\.xml|build\.gradle|CMakeLists\.txt|Makefile)$/),
    'Project configuration',
    'Lists dependencies and how the project is built or run (inferred from the file name).',
  )
  add(pick(/^(src\/)?(index|main|app|server)\.(ts|js|py|go|rs|c|cpp|java)$/), 'Likely entry point', 'Judging by its name, code execution probably starts here.')
  add(pick(/(^|\/)(tests?|__tests__|spec)\//), 'Tests', 'Tests show how the code is expected to behave.')
  add(pick(/^docs?\//), 'Documentation', 'Additional documentation for the project.')
  add(pick(/^LICEN[CS]E/i), 'Licence', 'Explains how you may reuse this code.')
  if (stops.length === 0) add(s.files[0], 'A first file', 'A file from the repository root.')
  return stops.slice(0, 8)
}

export function githubRoutes(d: Deps): Router {
  const r = Router()
  const route = (x: { path: string }) => x.path.replace(/^\/api/, '')
  const cache = new Map<string, { at: number; body: GithubTourResponse }>()

  r.post(route(API_ROUTES.githubTour), validateBody(GithubTourRequestSchema), async (req, res) => {
    if (!d.config.github.tourEnabled || !d.github) throw new AppError('NOT_IMPLEMENTED', 'Repository tours are not enabled yet.')
    const { repoUrl } = req.body as GithubTourRequest
    const [owner = '', repo = ''] = new URL(repoUrl).pathname.split('/').filter(Boolean)
    const name = repo.replace(/\.git$/, '')
    const key = `${owner}/${name}`.toLowerCase()
    const hit = cache.get(key)
    if (hit && Date.now() - hit.at < CACHE_TTL_MS) return void res.json({ ...hit.body, source: 'fallback' })

    const snap = await d.github.snapshot(owner, name, signalOf(res))
    let stops = heuristicStops(snap)
    let source: GithubTourResponse['source'] = 'fallback'
    if (d.llm) {
      const allowed = new Set(snap.files)
      try {
        const { value } = await generateStructured({
          llm: d.llm,
          system: tourSystemPrompt(),
          user: `Repository: ${snap.owner}/${snap.name}\nFiles (${snap.files.length}${snap.truncated ? ', truncated' : ''}):\n${untrusted('file_list', snap.files.join('\n'), 12_000)}\n\nREADME:\n${untrusted('readme', snap.readme ?? '(none)', 4000)}`,
          schema: AiTourSchema,
          check: (t) => t.stops.filter((s) => !allowed.has(s.path)).map((s) => ({ path: 'stops', message: `"${s.path}" is not in the file list` })),
          maxTokens: 1200,
          signal: signalOf(res),
        })
        stops = value.stops
        source = 'live'
      } catch (e) {
        if (signalOf(res).aborted) throw e
        d.log.warn({ code: (e as AppError).code }, 'AI tour failed; using heuristic tour')
      }
    }
    const body: GithubTourResponse = {
      repository: { owner: snap.owner, name: snap.name, description: snap.description?.slice(0, 400) ?? null, defaultBranch: snap.defaultBranch },
      stops,
      source,
    }
    cache.set(key, { at: Date.now(), body })
    res.json(body)
  })

  return r
}
