import { AppError, isAbortError } from '../validation/http'

export const TOUR_LIMITS = { maxEntries: 200, maxDepth: 3, readmeChars: 4000, maxRepoSizeKb: 500_000 } as const

const SKIP_DIRS = new Set([
  'node_modules', 'vendor', 'third_party', 'third-party', 'dist', 'build', 'out', 'target', '.git', '.next',
  'coverage', '__pycache__', '.venv', 'venv', 'bower_components', 'Pods', '.gradle', '.idea', '.vscode',
])
const BINARY_EXT = /\.(png|jpe?g|gif|webp|ico|svg|pdf|zip|gz|tgz|tar|7z|jar|exe|dll|so|dylib|bin|woff2?|ttf|otf|mp3|mp4|mov|wav|psd|lock)$/i

export interface RepoSnapshot {
  owner: string
  name: string
  description: string | null
  defaultBranch: string
  files: string[]
  readme: string | null
  truncated: boolean
}

/** Read-only GitHub REST access. Only GET requests exist here by design. */
export class GithubReader {
  private readonly token: string | undefined
  private readonly timeoutMs: number
  private readonly fetchImpl: typeof fetch

  constructor(token: string | undefined, timeoutMs = 10_000, fetchImpl: typeof fetch = fetch) {
    this.token = token
    this.timeoutMs = timeoutMs
    this.fetchImpl = fetchImpl
  }

  private async get(pathname: string, signal?: AbortSignal, accept = 'application/vnd.github+json'): Promise<Response> {
    const timeout = AbortSignal.timeout(this.timeoutMs)
    try {
      return await this.fetchImpl(`https://api.github.com${pathname}`, {
        method: 'GET',
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
        headers: {
          accept,
          'user-agent': 'sherpa-edu-tour',
          'x-github-api-version': '2022-11-28',
          ...(this.token ? { authorization: `Bearer ${this.token}` } : {}),
        },
      })
    } catch (e) {
      if (timeout.aborted || isAbortError(e)) throw new AppError('UPSTREAM_TIMEOUT', 'GitHub did not respond in time.')
      throw new AppError('UPSTREAM_UNAVAILABLE', 'GitHub is unreachable.')
    }
  }

  async snapshot(owner: string, repo: string, signal?: AbortSignal): Promise<RepoSnapshot> {
    const base = `/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}`
    const meta = await this.get(base, signal)
    if (meta.status === 404) throw new AppError('NOT_FOUND', 'Repository not found or not public.')
    if (meta.status === 403 || meta.status === 429) throw new AppError('UPSTREAM_UNAVAILABLE', 'GitHub rate limit reached, try again later.')
    if (!meta.ok) throw new AppError('UPSTREAM_UNAVAILABLE', `GitHub error (HTTP ${meta.status}).`)
    const m = (await meta.json()) as { name: string; owner: { login: string }; private: boolean; visibility?: string; size: number; default_branch: string; description: string | null }
    if (m.private || (m.visibility && m.visibility !== 'public')) throw new AppError('BAD_REQUEST', 'Only public repositories can be toured.')
    if (m.size > TOUR_LIMITS.maxRepoSizeKb) throw new AppError('PAYLOAD_TOO_LARGE', 'Repository is too large for a guided tour.')

    const treeRes = await this.get(`${base}/git/trees/${encodeURIComponent(m.default_branch)}?recursive=1`, signal)
    if (!treeRes.ok) throw new AppError('UPSTREAM_UNAVAILABLE', 'Could not read the repository file tree.')
    const tree = (await treeRes.json()) as { tree: { path: string; type: string }[]; truncated?: boolean }
    const { files, truncated } = filterTree(tree.tree, Boolean(tree.truncated))

    let readme: string | null = null
    const r = await this.get(`${base}/readme`, signal, 'application/vnd.github.raw+json')
    if (r.ok) readme = (await r.text()).slice(0, TOUR_LIMITS.readmeChars)

    return { owner: m.owner?.login ?? owner, name: m.name ?? repo, description: m.description, defaultBranch: m.default_branch, files, readme, truncated }
  }
}

/** Caps entries and depth; skips vendored, generated and binary files. */
export function filterTree(entries: { path: string; type: string }[], upstreamTruncated = false) {
  const files: string[] = []
  let truncated = upstreamTruncated
  for (const e of entries) {
    if (e.type !== 'blob') continue
    const parts = e.path.split('/')
    if (parts.length > TOUR_LIMITS.maxDepth) continue
    if (parts.slice(0, -1).some((d) => SKIP_DIRS.has(d))) continue
    if (BINARY_EXT.test(e.path) || /\.min\.(js|css)$/.test(e.path)) continue
    if (files.length >= TOUR_LIMITS.maxEntries) {
      truncated = true
      break
    }
    files.push(e.path)
  }
  return { files, truncated }
}
