import { execFileSync } from 'node:child_process'
import { readFileSync, writeFileSync } from 'node:fs'
import readline from 'node:readline/promises'

export const WHACKIEST_PREFIXES = [
  'whack',
  'unbreak',
  'polish',
  'brainwave',
  'experiment',
  'blueprint',
  'scribble',
  'tune',
  'checkpoint',
]

const PREFIX_RE = new RegExp(`^(${WHACKIEST_PREFIXES.join('|')}):\\s+.{4,}`, 'i')
const SECRET_FILE_RE = /(^|\/)(\.env(\..*)?|.*\.pem|.*\.key|credentials\.json)$/i
const SECRET_DIFF_RE = /(AKIA[0-9A-Z]{16}|sk_live_[0-9a-zA-Z]{16,}|ghp_[0-9a-zA-Z]{20,}|BEGIN (RSA|OPENSSH|EC) PRIVATE KEY)/

/**
 * Classifies a staged diff (file paths + diff text) into one of the 9 wHACKiest prefixes
 * and returns a meaningful commit message suggestion.
 */
export function classifyDiff(files, diffText) {
  if (!files || files.length === 0) {
    return {
      prefix: 'checkpoint',
      summary: 'empty working tree checkpoint',
      message: 'checkpoint: empty working tree checkpoint',
    }
  }

  const joined = `${files.join('\n')}\n${diffText}`.toLowerCase()

  let prefix = 'whack'
  if (files.every((f) => /\.(md|txt)$/i.test(f) || f.startsWith('docs/'))) {
    prefix = 'scribble'
  } else if (/\b(fix|bug|error|crash|regression|broken|null|undefined|403|404|500)\b/.test(joined)) {
    prefix = 'unbreak'
  } else if (/\b(perf|cache|optimiz|timeout|debounce|throttle|memory|speed|latency)\b/.test(joined)) {
    prefix = 'tune'
  } else if (files.some((f) => /schema|contract|registry|config|tsconfig|package\.json|\.githooks|\.github/.test(f))) {
    prefix = 'blueprint'
  } else if (/\b(experiment|prototype|spike|sandbox|wip|poc)\b/.test(joined)) {
    prefix = 'experiment'
  } else if (/\b(ai|bedrock|tutor|hint|prompt|model|brainwave|classifier)\b/.test(joined)) {
    prefix = 'brainwave'
  } else if (/\b(css|style|contrast|aria|spacing|padding|font|label|polish|ui)\b/.test(joined) || files.some((f) => /\.css$/i.test(f))) {
    prefix = 'polish'
  } else if (/\b(backup|bundle|checkpoint|snapshot|milestone)\b/.test(joined)) {
    prefix = 'checkpoint'
  }

  const area = files[0]?.split('/').slice(0, 2).join('/') || 'workspace'
  const summary =
    files.length === 1
      ? `update ${files[0]}`
      : `update ${files.length} files in ${area}`

  const bullets = files.slice(0, 6).map((f) => `- ${f}`)
  const message = bullets.length > 0 ? `${prefix}: ${summary}\n\n${bullets.join('\n')}` : `${prefix}: ${summary}`
  return { prefix, summary, message }
}

export function checkStagedSafety(files, diffText) {
  const issues = []
  if (!files || files.length === 0) {
    issues.push('No staged changes detected.')
    return { ok: false, issues }
  }
  for (const f of files) {
    if (SECRET_FILE_RE.test(f)) {
      issues.push(`Refusing to commit sensitive file: ${f}`)
    }
  }
  const addedLines = diffText
    .split(/\r?\n/)
    .filter((l) => l.startsWith('+') && !l.startsWith('+++'))
    .join('\n')
  if (SECRET_DIFF_RE.test(addedLines)) {
    issues.push('Potential secret or private key detected in staged diff.')
  }
  return { ok: issues.length === 0, issues }
}

export function isValidWhackiestMessage(message) {
  const firstLine = message.split(/\r?\n/)[0]?.trim() ?? ''
  return PREFIX_RE.test(firstLine)
}

export function getStagedFiles() {
  const out = execFileSync('git', ['diff', '--cached', '--name-only'], { encoding: 'utf8' })
  return out
    .split(/\r?\n/)
    .map((s) => s.trim())
    .filter(Boolean)
}

export function getStagedDiff() {
  return execFileSync('git', ['diff', '--cached', '--unified=2'], {
    encoding: 'utf8',
    maxBuffer: 2 * 1024 * 1024,
  })
}

async function runCli() {
  const args = process.argv.slice(2)

  if (args[0] === '--validate') {
    const msgFile = args[1]
    const content = readFileSync(msgFile, 'utf8')
    const cleaned = content
      .split(/\r?\n/)
      .filter((line) => !line.startsWith('#'))
      .join('\n')
      .trim()
    if (!isValidWhackiestMessage(cleaned)) {
      console.error(
        `Commit message must start with one of: ${WHACKIEST_PREFIXES.join(', ')} (e.g. "unbreak: fix plane hint")`,
      )
      process.exit(1)
    }
    process.exit(0)
  }

  const files = getStagedFiles()
  const diff = files.length > 0 ? getStagedDiff() : ''

  if (args[0] === '--check-staged') {
    const safety = checkStagedSafety(files, diff)
    if (!safety.ok) {
      console.error(safety.issues.join('\n'))
      process.exit(1)
    }
    const suggestion = classifyDiff(files, diff)
    console.log(`[wHACKiest] Staged check passed (${files.length} file(s), suggested prefix: ${suggestion.prefix}:)`)
    process.exit(0)
  }

  if (files.length === 0) {
    console.log('No staged changes found.')
    process.exit(0)
  }

  const suggestion = classifyDiff(files, diff)

  if (args[0] === '--suggest') {
    console.log(suggestion.message)
    process.exit(0)
  }

  if (args[0] === '--prepare') {
    const msgFile = args[1]
    const existing = readFileSync(msgFile, 'utf8')
    if (existing.trim() && !existing.trim().startsWith('#')) {
      process.exit(0)
    }

    if (process.stdin.isTTY) {
      console.log(`\n[wHACKiest] Suggested commit message:\n\n${suggestion.message}\n`)
      const rl = readline.createInterface({ input: process.stdin, output: process.stdout })
      const choice = (await rl.question('Accept [A], Edit [E], or Cancel [C]? ')).trim().toLowerCase()
      if (choice === 'c') {
        rl.close()
        process.exit(1)
      }
      if (choice === 'e') {
        const custom = (await rl.question('Enter commit title (<prefix>: <summary>): ')).trim()
        rl.close()
        if (!isValidWhackiestMessage(custom)) {
          console.error('Invalid wHACKiest prefix.')
          process.exit(1)
        }
        writeFileSync(msgFile, `${custom}\n\n${existing}`, 'utf8')
        process.exit(0)
      }
      rl.close()
    }

    writeFileSync(msgFile, `${suggestion.message}\n\n${existing}`, 'utf8')
  }
}

if (import.meta.url === `file://${process.argv[1]}`) {
  await runCli()
}
