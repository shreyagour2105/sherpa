import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync, writeFileSync } from 'node:fs'
import path from 'node:path'

const ROOT = path.resolve(import.meta.dirname, '..', '..')

export function collectRepoSnapshot(rootDir = ROOT) {
  const pkg = JSON.parse(readFileSync(path.join(rootDir, 'package.json'), 'utf8'))
  const workspaces = Array.isArray(pkg.workspaces) ? pkg.workspaces : []

  const lessonsDir = path.join(rootDir, 'content', 'lessons')
  const lessons = existsSync(lessonsDir)
    ? readdirSync(lessonsDir, { recursive: true })
        .map((f) => String(f))
        .filter((f) => f.endsWith('.json'))
        .sort()
    : []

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
    workflows,
    recentCommits,
  }
}

export function renderPersonalizedReadme(snapshot) {
  return `# ${snapshot.name} (v${snapshot.version})

> Auto-generated from repository contents by \`scripts/brownie/generate-readme.mjs\`.

## Repository Overview

- **Workspaces**: ${snapshot.workspaces.join(', ') || 'root'}
- **Reviewed Interactive Lessons**: ${snapshot.lessonCount}
- **Available NPM Scripts**: ${snapshot.scripts.map((s) => `\`${s}\``).join(', ')}
- **GitHub Workflows**: ${snapshot.workflows.map((w) => `\`${w}\``).join(', ') || 'none'}

## Recent Activity

${snapshot.recentCommits.map((c) => `- \`${c}\``).join('\n') || '- No commits recorded'}

## wHACKiest Commit Prefixes

\`whack:\`, \`unbreak:\`, \`polish:\`, \`brainwave:\`, \`experiment:\`, \`blueprint:\`, \`scribble:\`, \`tune:\`, \`checkpoint:\`
`
}

if (import.meta.url === `file://${process.argv[1]}`) {
  const snapshot = collectRepoSnapshot()
  const markdown = renderPersonalizedReadme(snapshot)
  if (process.argv.includes('--check')) {
    console.log(`README snapshot ready: ${snapshot.lessonCount} lessons, ${snapshot.workspaces.length} workspaces.`)
    process.exit(0)
  }
  const outPath = path.join(ROOT, 'docs', 'GENERATED_README.md')
  writeFileSync(outPath, markdown, 'utf8')
  console.log(`Wrote ${outPath}`)
}
