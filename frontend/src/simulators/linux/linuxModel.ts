import { LINUX_T, type FieldMap, type PracticeAction } from '@sherpa/shared'
import { appendRun, err, info, newTerm, out, splitWords, type TermLine, type TermState } from '../practice/terminal'
import { done, type PracticeBase } from '../practice/types'

export type Node = { type: 'dir' } | { type: 'file'; content: string }
export type Fs = Record<string, Node>

export const HOME = '/home/learner'

export interface LinuxState extends PracticeBase {
  term: TermState
  fs: Fs
  cwd: string
  lastCommand: string | null
  lastOk: boolean
  catLast: string | null
  lsRuns: number
  manLast: string | null
  firstCmd: string | null
  lastCmd: string | null
  pipeUsed: boolean
  redirectUsed: boolean
  outputLines: number
  manOpen: string | null
}

const LOG = [
  '09:00:01 INFO  server starting on port 8080',
  '09:00:02 INFO  connected to database',
  '09:03:15 WARN  slow request: /reports took 2.4 s',
  '09:05:40 ERROR could not send email: timeout',
  '09:07:12 INFO  user ada signed in',
  '09:09:30 ERROR payment service returned 503',
  '09:10:02 INFO  retrying payment',
  '09:10:04 INFO  payment ok',
  '09:12:55 WARN  disk 81% full',
  '09:15:21 ERROR could not send email: timeout',
  '09:20:00 INFO  nightly backup started',
  '09:24:47 ERROR backup failed: disk full',
  '09:25:00 INFO  user sam signed out',
].join('\n')

function seedFs(): Fs {
  const f = (content: string): Node => ({ type: 'file', content })
  const d: Node = { type: 'dir' }
  return {
    '/': d,
    '/home': d,
    [HOME]: d,
    [`${HOME}/Documents`]: d,
    [`${HOME}/Documents/notes.txt`]: f('Shell practice notes\n- pwd prints where you are\n- ls lists what is here\n- cd moves you somewhere else\n'),
    [`${HOME}/Documents/todo.txt`]: f('buy milk\nfinish report\ncall the bank\n'),
    [`${HOME}/Downloads`]: d,
    [`${HOME}/Downloads/report-final.txt`]: f('Quarterly report — final version\n'),
    [`${HOME}/Downloads/old-installer.sh`]: f('#!/bin/sh\necho "this installer is out of date"\n'),
    [`${HOME}/Downloads/photo.jpg`]: f('(binary image data)\n'),
    [`${HOME}/logs`]: d,
    [`${HOME}/logs/app.log`]: f(LOG + '\n'),
    [`${HOME}/projects`]: d,
  }
}

export function initLinux(lessonId: string): LinuxState {
  void lessonId
  return {
    revision: 0,
    lastAction: null,
    term: newTerm(['Practice shell · a simulated Linux terminal, nothing here touches your computer.', 'Type a command and press Enter. Type help to see what works.']),
    fs: seedFs(),
    cwd: HOME,
    lastCommand: null,
    lastOk: true,
    catLast: null,
    lsRuns: 0,
    manLast: null,
    firstCmd: null,
    lastCmd: null,
    pipeUsed: false,
    redirectUsed: false,
    outputLines: 0,
    manOpen: null,
  }
}

export const tilde = (p: string) => (p === HOME ? '~' : p.startsWith(HOME + '/') ? '~' + p.slice(HOME.length) : p)
export const promptOf = (s: LinuxState) => `learner@sherpa:${tilde(s.cwd)}$ `

export function resolve(cwd: string, raw: string): string {
  let p = raw
  if (p === '~' || p.startsWith('~/')) p = HOME + p.slice(1)
  const parts = (p.startsWith('/') ? p : `${cwd}/${p}`).split('/')
  const stack: string[] = []
  for (const part of parts) {
    if (!part || part === '.') continue
    if (part === '..') stack.pop()
    else stack.push(part)
  }
  return '/' + stack.join('/')
}
const parentOf = (p: string) => (p.lastIndexOf('/') <= 0 ? '/' : p.slice(0, p.lastIndexOf('/')))
const baseName = (p: string) => p.slice(p.lastIndexOf('/') + 1)
export const childrenOf = (fs: Fs, dir: string) =>
  Object.keys(fs)
    .filter((p) => p !== dir && parentOf(p) === dir && p !== '/')
    .sort((a, b) => baseName(a).localeCompare(baseName(b)))

const MAN: Record<string, string> = {
  pwd: 'pwd — print the full path of the directory you are in.',
  ls: 'ls [-l] [-a] [path] — list what is in a directory. -l shows one entry per line with details; -a includes hidden files.',
  cd: 'cd [path] — change directory. cd .. goes up one level; cd or cd ~ goes home.',
  cat: 'cat file... — print files to the screen.',
  mkdir: 'mkdir [-p] dir — make a directory. -p also makes missing parent directories.',
  touch: 'touch file — create an empty file (or update its timestamp).',
  mv: 'mv source target — move or rename a file. If target is a directory, the file goes inside it.',
  cp: 'cp [-r] source target — copy a file. -r copies a whole directory.',
  rm: 'rm [-r] path — remove a file for good: there is no recycle bin. -r removes a directory and everything in it.',
  grep: 'grep [-i] [-n] [-c] pattern [file] — print lines that contain pattern. -i ignores case, -n numbers lines, -c only counts them.',
  wc: 'wc [-l] [file] — count lines, words and characters. -l counts lines only.',
  head: 'head [-n N] [file] — print the first N lines (default 10).',
  tail: 'tail [-n N] [file] — print the last N lines (default 10).',
  sort: 'sort [file] — print lines in alphabetical order.',
  echo: 'echo text — print text. Add > file to write it to a file, or >> file to append.',
  man: 'man command — show the manual page for a command. Here pages are short summaries.',
}

type Res = { lines: string[]; errors: string[]; ok: boolean; hint?: string }
const fail = (msg: string, hint?: string): Res => ({ lines: [], errors: [msg], ok: false, hint })

interface Ctx {
  fs: Fs
  cwd: string
  catLast: string | null
  manOpen: string | null
}

function readFile(ctx: Ctx, cmd: string, raw: string): string[] | Res {
  const p = resolve(ctx.cwd, raw)
  const node = ctx.fs[p]
  if (!node) return fail(`${cmd}: ${raw}: No such file or directory`, `There’s no ${raw} here. Run ls to see the names, and check you’re in the right directory with pwd.`)
  if (node.type === 'dir') return fail(`${cmd}: ${raw}: Is a directory`, `${raw} is a directory. Use ls ${raw} to look inside it.`)
  return node.content.replace(/\n$/, '').split('\n')
}

function runOne(ctx: Ctx, words: string[], stdin: string[] | null): Res {
  const [cmd, ...args] = words
  const flags = args.filter((a) => /^-[a-zA-Z]+$/.test(a)).join('').replace(/-/g, '')
  const plain = args.filter((a) => !/^-[a-zA-Z]+$/.test(a))
  switch (cmd) {
    case 'pwd':
      return { lines: [ctx.cwd], errors: [], ok: true }
    case 'ls': {
      const target = plain[0] ? resolve(ctx.cwd, plain[0]) : ctx.cwd
      const node = ctx.fs[target]
      if (!node) return fail(`ls: cannot access '${plain[0]}': No such file or directory`, `There’s no ${plain[0]} here. Run ls on its own to see what is.`)
      if (node.type === 'file') return { lines: [baseName(target)], errors: [], ok: true }
      const kids = childrenOf(ctx.fs, target)
      const names = kids.map((k) => (ctx.fs[k].type === 'dir' ? `${baseName(k)}/` : baseName(k)))
      const all = flags.includes('a') ? ['./', '../', '.bashrc', ...names] : names
      if (flags.includes('l')) {
        return {
          lines: [`total ${kids.length}`, ...all.map((n) => `${n.endsWith('/') ? 'drwxr-xr-x' : '-rw-r--r--'}  learner learner  ${n}`)],
          errors: [],
          ok: true,
        }
      }
      return { lines: all.length ? [all.join('  ')] : [], errors: [], ok: true }
    }
    case 'cd': {
      const target = resolve(ctx.cwd, plain[0] ?? '~')
      const node = ctx.fs[target]
      if (!node) return fail(`cd: ${plain[0]}: No such file or directory`, `There’s no directory called ${plain[0]} here. Names are case-sensitive: Documents, not documents.`)
      if (node.type !== 'dir') return fail(`cd: ${plain[0]}: Not a directory`, `${plain[0]} is a file. Use cat to read it.`)
      ctx.cwd = target
      return { lines: [], errors: [], ok: true }
    }
    case 'cat': {
      if (!plain.length) return stdin ? { lines: stdin, errors: [], ok: true } : fail('cat: missing file operand', 'Say which file: cat notes.txt')
      const lines: string[] = []
      for (const f of plain) {
        const r = readFile(ctx, 'cat', f)
        if (!Array.isArray(r)) return r
        lines.push(...r)
        ctx.catLast = tilde(resolve(ctx.cwd, f))
      }
      return { lines, errors: [], ok: true }
    }
    case 'mkdir': {
      if (!plain.length) return fail('mkdir: missing operand', 'Name the directory: mkdir archive')
      for (const d of plain) {
        const p = resolve(ctx.cwd, d)
        if (ctx.fs[p]) return fail(`mkdir: cannot create directory '${d}': File exists`, `${d} already exists.`)
        if (!ctx.fs[parentOf(p)]) {
          if (!flags.includes('p')) return fail(`mkdir: cannot create directory '${d}': No such file or directory`, 'A parent directory is missing. Add -p to create it too.')
          let cur = ''
          for (const part of p.split('/').filter(Boolean)) {
            cur += '/' + part
            if (!ctx.fs[cur]) ctx.fs[cur] = { type: 'dir' }
          }
        }
        ctx.fs[p] = { type: 'dir' }
      }
      return { lines: [], errors: [], ok: true }
    }
    case 'touch': {
      if (!plain.length) return fail('touch: missing file operand', 'Name the file: touch index.html')
      for (const f of plain) {
        const p = resolve(ctx.cwd, f)
        if (!ctx.fs[parentOf(p)]) return fail(`touch: cannot touch '${f}': No such file or directory`, 'That directory doesn’t exist yet.')
        if (!ctx.fs[p]) ctx.fs[p] = { type: 'file', content: '' }
      }
      return { lines: [], errors: [], ok: true }
    }
    case 'mv':
    case 'cp': {
      if (plain.length < 2) return fail(`${cmd}: missing destination file operand`, `${cmd} needs a source and a destination: ${cmd} file target/`)
      const [srcRaw, dstRaw] = plain
      const src = resolve(ctx.cwd, srcRaw)
      const node = ctx.fs[src]
      if (!node) return fail(`${cmd}: cannot stat '${srcRaw}': No such file or directory`, `There’s no ${srcRaw}. Paths are relative to where you are — check with pwd and ls.`)
      let dst = resolve(ctx.cwd, dstRaw)
      if (ctx.fs[dst]?.type === 'dir') dst = `${dst}/${baseName(src)}`
      if (!ctx.fs[parentOf(dst)]) return fail(`${cmd}: cannot move '${srcRaw}' to '${dstRaw}': No such file or directory`, `The folder for ${dstRaw} doesn’t exist yet. Create it with mkdir first.`)
      if (node.type === 'dir' && cmd === 'cp' && !flags.includes('r')) return fail(`cp: -r not specified; omitting directory '${srcRaw}'`, 'To copy a directory, add -r.')
      const moved = Object.keys(ctx.fs).filter((p) => p === src || p.startsWith(src + '/'))
      for (const p of moved) {
        ctx.fs[dst + p.slice(src.length)] = ctx.fs[p].type === 'file' ? { ...(ctx.fs[p] as { type: 'file'; content: string }) } : { type: 'dir' }
        if (cmd === 'mv') delete ctx.fs[p]
      }
      if (cmd === 'mv' && (ctx.cwd === src || ctx.cwd.startsWith(src + '/'))) ctx.cwd = dst
      return { lines: [], errors: [], ok: true }
    }
    case 'rm':
    case 'rmdir': {
      if (!plain.length) return fail(`${cmd}: missing operand`, `Say what to remove: ${cmd} name`)
      for (const f of plain) {
        const p = resolve(ctx.cwd, f)
        if (p === '/' || p === HOME || p === '/home') return fail(`${cmd}: refusing to remove '${f}'`, 'That would delete everything. This practice shell won’t let you — and on a real machine, nothing would stop you.')
        const node = ctx.fs[p]
        if (!node) return fail(`${cmd}: cannot remove '${f}': No such file or directory`, `There’s no ${f}. Check the path with ls.`)
        const kids = Object.keys(ctx.fs).filter((q) => q.startsWith(p + '/'))
        if (node.type === 'dir') {
          if (cmd === 'rm' && !flags.includes('r')) return fail(`rm: cannot remove '${f}': Is a directory`, 'Use rm -r to remove a directory and everything in it — carefully.')
          if (cmd === 'rmdir' && kids.length) return fail(`rmdir: failed to remove '${f}': Directory not empty`, 'rmdir only removes empty directories.')
        }
        if (ctx.cwd === p || ctx.cwd.startsWith(p + '/')) return fail(`${cmd}: cannot remove '${f}': you are inside it`, 'cd out of it first.')
        ;[p, ...kids].forEach((q) => delete ctx.fs[q])
      }
      return { lines: [], errors: [], ok: true }
    }
    case 'echo':
      return { lines: [args.join(' ')], errors: [], ok: true }
    case 'grep': {
      const [pattern, file] = plain
      if (pattern === undefined) return fail('Usage: grep [OPTION]... PATTERN [FILE]...', 'Give a pattern and a file: grep ERROR logs/app.log')
      let src: string[]
      if (file) {
        const r = readFile(ctx, 'grep', file)
        if (!Array.isArray(r)) return r
        src = r
      } else if (stdin) src = stdin
      else return fail('grep: no file given', 'Give grep a file to search: grep ERROR logs/app.log')
      const ci = flags.includes('i')
      const hits = src.map((l, i) => ({ l, i })).filter(({ l }) => (ci ? l.toLowerCase().includes(pattern.toLowerCase()) : l.includes(pattern)))
      if (flags.includes('c')) return { lines: [String(hits.length)], errors: [], ok: true }
      return { lines: hits.map(({ l, i }) => (flags.includes('n') ? `${i + 1}:${l}` : l)), errors: [], ok: true }
    }
    case 'wc':
    case 'head':
    case 'tail':
    case 'sort': {
      let src: string[]
      const file = plain.filter((a) => !/^\d+$/.test(a))[0]
      if (file) {
        const r = readFile(ctx, cmd, file)
        if (!Array.isArray(r)) return r
        src = r
      } else if (stdin) src = stdin
      else return fail(`${cmd}: needs a file or piped input`, `Try: ${cmd} notes.txt, or send it output with a pipe |.`)
      if (cmd === 'sort') return { lines: [...src].sort(), errors: [], ok: true }
      if (cmd === 'wc') {
        const words = src.join(' ').split(/\s+/).filter(Boolean).length
        const chars = src.reduce((n, l) => n + l.length + 1, 0)
        return { lines: [flags.includes('l') ? `${src.length}${file ? ` ${file}` : ''}` : `${src.length} ${words} ${chars}${file ? ` ${file}` : ''}`], errors: [], ok: true }
      }
      const nIdx = args.indexOf('-n')
      const n = nIdx >= 0 && /^\d+$/.test(args[nIdx + 1] ?? '') ? Number(args[nIdx + 1]) : 10
      return { lines: cmd === 'head' ? src.slice(0, n) : src.slice(-n), errors: [], ok: true }
    }
    case 'man': {
      const page = plain[0]
      if (!page) return fail('What manual page do you want?', 'Name a command: man grep')
      const text = MAN[page]
      if (!text) return fail(`No manual entry for ${page}`, `This practice shell has short pages for: ${Object.keys(MAN).join(', ')}.`)
      ctx.manOpen = page
      return { lines: [`${page.toUpperCase()}(1)`, '', text], errors: [], ok: true }
    }
    case 'help':
      return {
        lines: [
          'Commands in this practice shell:',
          '  pwd  ls [-l -a]  cd  cat  mkdir [-p]  touch  mv  cp [-r]  rm [-r]  rmdir',
          '  echo  grep [-i -n -c]  wc [-l]  head  tail  sort  man  clear',
          '  Pipes:  cmd1 | cmd2      Redirect:  cmd > file   cmd >> file',
        ],
        errors: [],
        ok: true,
      }
    default:
      return fail(`${cmd}: command not found`, `${cmd} isn’t available in this practice shell. Type help to see what is.`)
  }
}

/** Splits on | outside quotes. */
function splitPipes(line: string): string[] {
  const parts: string[] = []
  let cur = ''
  let q: string | null = null
  for (const ch of line) {
    if (q) {
      if (ch === q) q = null
      cur += ch
    } else if (ch === '"' || ch === "'") {
      q = ch
      cur += ch
    } else if (ch === '|') {
      parts.push(cur)
      cur = ''
    } else cur += ch
  }
  parts.push(cur)
  return parts
}

export function reduceLinux(s: LinuxState, a: PracticeAction): LinuxState {
  if (a.target === LINUX_T.tree) return done(s, a, {})
  if (a.target !== LINUX_T.input) return done(s, a, {}, false, 'That control isn’t part of this simulator.')
  if (a.type === 'set_text') return { ...s, term: { ...s.term, draft: (a.value ?? '').slice(0, 300) }, revision: s.revision + 1, lastAction: null }

  const line = (a.value ?? s.term.draft).trim()
  const prompt = promptOf(s)
  const normal = line.replace(/\s+/g, ' ')
  const base = { lastCommand: normal.slice(0, 80) || null }
  if (!line) return done(s, a, { term: appendRun(s.term, prompt, '', []), ...base })
  if (line === 'clear') return done(s, a, { term: appendRun(s.term, prompt, line, [], true), ...base, lastOk: true, firstCmd: 'clear', lastCmd: 'clear', pipeUsed: false, redirectUsed: false, outputLines: 0 })

  // Redirect: only at the end of the line, outside quotes.
  let body = line
  let redirect: { file: string; append: boolean } | null = null
  const m = /^(.*?)\s*(>>?)\s*([^\s>|'"]+)\s*$/.exec(line)
  if (m && (m[1].split('"').length % 2 === 1) && (m[1].split("'").length % 2 === 1)) {
    body = m[1]
    redirect = { file: m[3], append: m[2] === '>>' }
  }
  const stages = splitPipes(body).map((p) => splitWords(p.trim()))
  const ctx: Ctx = { fs: { ...s.fs }, cwd: s.cwd, catLast: s.catLast, manOpen: null }
  const names = stages.map((w) => (w && w[0]) || '')
  let res: Res = { lines: [], errors: [], ok: true }
  if (stages.some((w) => w === null)) res = fail('syntax error: unclosed quote', 'A quote isn’t closed.')
  else if (stages.some((w) => !w!.length)) res = fail('syntax error near unexpected token `|`', 'Something is missing on one side of the pipe |.')
  else {
    let stdin: string[] | null = null
    for (const words of stages as string[][]) {
      res = runOne(ctx, words, stdin)
      if (!res.ok) break
      stdin = res.lines
    }
  }
  let lines: TermLine[] = [...res.lines.map(out), ...res.errors.map(err)]
  if (res.ok && redirect) {
    const p = resolve(ctx.cwd, redirect.file)
    if (ctx.fs[p]?.type === 'dir') res = fail(`bash: ${redirect.file}: Is a directory`, 'Redirect into a file name, not a directory.')
    else if (!ctx.fs[parentOf(p)]) res = fail(`bash: ${redirect.file}: No such file or directory`, 'That directory doesn’t exist.')
    else {
      const prev = ctx.fs[p]?.type === 'file' ? (ctx.fs[p] as { content: string }).content : ''
      const text = res.lines.length ? res.lines.join('\n') + '\n' : ''
      ctx.fs[p] = { type: 'file', content: redirect.append ? prev + text : text }
      lines = []
    }
    if (!res.ok) lines = res.errors.map(err)
  }
  if (!res.ok && res.hint) lines.push(info(`hint: ${res.hint}`))
  const lsRan = names.includes('ls') && res.ok
  return done(
    s,
    a,
    {
      ...base,
      fs: res.ok ? ctx.fs : s.fs,
      cwd: res.ok ? ctx.cwd : s.cwd,
      term: appendRun(s.term, prompt, line, lines),
      lastOk: res.ok,
      catLast: res.ok ? ctx.catLast : s.catLast,
      lsRuns: s.lsRuns + (lsRan ? 1 : 0),
      manLast: res.ok && ctx.manOpen ? ctx.manOpen : s.manLast,
      manOpen: ctx.manOpen,
      firstCmd: names[0] || null,
      lastCmd: names[names.length - 1] || null,
      pipeUsed: stages.length > 1,
      redirectUsed: res.ok && redirect !== null,
      outputLines: res.ok && !redirect ? res.lines.length : 0,
    },
    res.ok,
    res.ok ? undefined : res.hint ?? res.errors[0],
  )
}

export function linuxFields(s: LinuxState): FieldMap {
  const has = (p: string) => s.fs[`${HOME}/${p}`] !== undefined
  const errors = s.fs[`${HOME}/errors.txt`]
  return {
    lastCommand: s.lastCommand,
    lastCommandOk: s.lastOk,
    cwd: tilde(s.cwd),
    'cat.lastFile': s.catLast,
    'ls.runs': s.lsRuns,
    'man.lastPage': s.manLast,
    'dir.archive': s.fs[`${HOME}/archive`]?.type === 'dir',
    'archive.hasReport': has('archive/report-final.txt'),
    'downloads.hasReport': has('Downloads/report-final.txt'),
    'archive.hasNotesBackup': has('archive/notes-backup.txt'),
    'documents.hasNotes': has('Documents/notes.txt'),
    'downloads.hasInstaller': has('Downloads/old-installer.sh'),
    'cmd.first': s.firstCmd,
    'cmd.last': s.lastCmd,
    'pipe.used': s.pipeUsed,
    'redirect.used': s.redirectUsed,
    'output.lines': s.outputLines,
    'errorsFile.lines': errors?.type === 'file' ? errors.content.split('\n').filter(Boolean).length : 0,
  }
}
