// Runs the backend and frontend dev servers together without extra dependencies.
// Before starting, it checks that nothing else (for example a backend left running from
// another checkout of Sherpa) is already listening on the backend port. A stale backend
// serves old code and old configuration, which looks like "Ecto is offline" in the UI.
import { spawn } from 'node:child_process'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm'
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const workspace = path.basename(root)
const port = Number.parseInt(process.env.PORT ?? '8787', 10) || 8787

async function existingBackend() {
  try {
    const res = await fetch(`http://127.0.0.1:${port}/api/health`, { signal: AbortSignal.timeout(1500) })
    const body = await res.json().catch(() => ({}))
    return { running: true, workspace: body?.instance?.workspace, startedAt: body?.instance?.startedAt }
  } catch {
    return { running: false }
  }
}

const found = await existingBackend()
if (found.running) {
  const where = found.workspace ? `from the "${found.workspace}" folder` : 'from an unknown program'
  const same = found.workspace === workspace
  console.error(
    [
      '',
      `Port ${port} is already in use by a backend ${where}${found.startedAt ? `, started ${found.startedAt}` : ''}.`,
      same
        ? 'It looks like an earlier "npm run dev" from this folder is still running. Stop it first so you get the current code.'
        : `This checkout is "${workspace}". Requests would go to the other backend, with its own code and settings.`,
      `Stop that process (or set PORT to a free port) and run "npm run dev" again.`,
      '',
    ].join('\n'),
  )
  process.exit(1)
}

const children = ['backend', 'frontend'].map((ws) => spawn(npm, ['run', 'dev', '-w', ws], { stdio: 'inherit' }))

const shutdown = () => {
  for (const child of children) child.kill('SIGTERM')
}
process.on('SIGINT', shutdown)
process.on('SIGTERM', shutdown)
for (const child of children) {
  child.on('exit', (code) => {
    if (code && code !== 0) {
      shutdown()
      process.exitCode = code
    }
  })
}
