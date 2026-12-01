import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const ROOT = path.resolve(import.meta.dirname, '..', '..')

export const AUTO_START = '<!-- SHERPA:AUTO-GENERATED-START -->'
export const AUTO_END = '<!-- SHERPA:AUTO-GENERATED-END -->'

export function collectRepoSnapshot(rootDir = ROOT) {
  const pkg = JSON.parse(readFileSync(path.join(rootDir, 'package.json'), 'utf8'))
  const workspaces = Array.isArray(pkg.workspaces) ? pkg.workspaces : []

  const lessonsDir = path.join(rootDir, 'content', 'lessons')
  const lessons = existsSync(lessonsDir)
    ? readdirSync(lessonsDir, { recursive: true })
        .map((f) => String(f).replace(/\\/g, '/'))
        .filter((f) => f.endsWith('.json'))
        .sort()
    : []

  const categories = {}
  for (const lesson of lessons) {
    const top = lesson.includes('/') ? lesson.split('/')[0] : lesson.split('-')[0]
    categories[top] = (categories[top] ?? 0) + 1
  }

  const workflowsDir = path.join(rootDir, '.github', 'workflows')
  const workflows = existsSync(workflowsDir)
    ? readdirSync(workflowsDir).filter((f) => /\.(yml|yaml)$/.test(f)).sort()
    : []

  let recentCommits = []
  try {
    recentCommits = execFileSync('git', ['log', '-n', '5', '--pretty=format:%h %s'], {
      cwd: rootDir,
      encoding: 'utf8',
    })
      .split(/\r?\n/)
      .filter(Boolean)
  } catch {
    recentCommits = []
  }

  return {
    name: pkg.name ?? 'sherpa',
    version: pkg.version ?? '0.1.0',
    workspaces,
    scripts: Object.keys(pkg.scripts ?? {}),
    lessonCount: lessons.length,
    lessons,
    categories,
    workflows,
    recentCommits,
  }
}

export function renderAutoSection(snapshot) {
  const categoryLines =
    Object.entries(snapshot.categories)
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([cat, count]) => `  - **${cat}**: ${count} lesson(s)`)
      .join('\n') || '  - No lesson JSON files found'

  return `${AUTO_START}
## Sherpa Architecture & Live Repository Snapshot

- **Package**: \`${snapshot.name}\` (v${snapshot.version})
- **Workspaces**: ${snapshot.workspaces.map((w) => `\`${w}\``).join(', ') || 'root'}
- **Interactive Lessons**: ${snapshot.lessonCount} total
${categoryLines}
- **NPM Scripts**: ${snapshot.scripts.map((s) => `\`${s}\``).join(', ')}
- **GitHub Workflows**: ${snapshot.workflows.map((w) => `\`${w}\``).join(', ') || 'none'}

### Setup & Usage

\`\`\`bash
npm install
npm run dev          # Start frontend (:5173) and backend (:3001)
npm run check        # Lint, typecheck, unit tests, and production build
npm run test:e2e     # Playwright + Axe Core browser suite
\`\`\`

### Recent Commits

${snapshot.recentCommits.map((c) => `- \`${c}\``).join('\n') || '- No commits recorded'}

### wHACKiest Commit Prefixes

\`whack:\`, \`unbreak:\`, \`polish:\`, \`brainwave:\`, \`experiment:\`, \`blueprint:\`, \`scribble:\`, \`tune:\`, \`checkpoint:\`
${AUTO_END}`
}

/**
 * Merges the auto-generated section into existing README content without
 * overwriting manually authored prose outside AUTO_START..AUTO_END.
 */
export function mergeReadmeContent(existingReadme, autoSection) {
  const startIdx = existingReadme.indexOf(AUTO_START)
  const endIdx = existingReadme.indexOf(AUTO_END)
  if (startIdx !== -1 && endIdx !== -1 && endIdx >= startIdx) {
    const before = existingReadme.slice(0, startIdx).trimEnd()
    const after = existingReadme.slice(endIdx + AUTO_END.length).trimStart()
    return [before, autoSection, after].filter(Boolean).join('\n\n') + '\n'
  }
  const trimmed = existingReadme.trimEnd()
  return trimmed ? `${trimmed}\n\n${autoSection}\n` : `${autoSection}\n`
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const snapshot = collectRepoSnapshot()
  const autoSection = renderAutoSection(snapshot)
  if (process.argv.includes('--check')) {
    console.log(`README snapshot ready: ${snapshot.lessonCount} lessons, ${snapshot.workspaces.length} workspaces.`)
    process.exit(0)
  }
  const readmePath = path.join(ROOT, 'README.md')
  const existing = existsSync(readmePath) ? readFileSync(readmePath, 'utf8') : ''
  const merged = mergeReadmeContent(existing, autoSection)
  if (process.argv.includes('--write')) {
    writeFileSync(readmePath, merged, 'utf8')
    console.log(`Updated ${readmePath} (manual sections preserved)`)
  } else {
    const outPath = path.join(ROOT, 'docs', 'GENERATED_README.md')
    writeFileSync(outPath, `${autoSection}\n`, 'utf8')
    console.log(`Wrote ${outPath}`)
  }
}
