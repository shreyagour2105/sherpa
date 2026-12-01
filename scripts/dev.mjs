// Runs the backend and frontend dev servers together without extra dependencies.
import { spawn } from 'node:child_process'

const npm = process.platform === 'win32' ? 'npm.cmd' : 'npm'
const children = ['backend', 'frontend'].map((workspace) =>
  spawn(npm, ['run', 'dev', '-w', workspace], { stdio: 'inherit' }),
)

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
