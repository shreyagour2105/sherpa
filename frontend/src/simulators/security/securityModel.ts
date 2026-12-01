import { SEC_T, type FieldMap, type GhostAction, type LessonStep, type PracticeAction } from '@sherpa/shared'
import { done, pointAtTab, type PracticeBase } from '../practice/types'

export type SecView = 'app' | 'code' | 'db' | 'logs'
export interface User {
  name: string
  role: 'admin' | 'member'
  password: string
}
export const USERS: User[] = [
  { name: 'ada', role: 'admin', password: 'correct-horse-battery' },
  { name: 'sam', role: 'member', password: 'password1' },
  { name: 'lee', role: 'member', password: 'T4ble-Lamp-Orbit' },
]
export const INVOICES: Record<number, { owner: string; item: string; amount: string }> = {
  1041: { owner: 'ada', item: 'Annual team plan', amount: '£1,240.00' },
  1042: { owner: 'sam', item: 'Hiking boots', amount: '£89.00' },
  1043: { owner: 'lee', item: 'Desk lamp', amount: '£34.50' },
}
const HASH: Record<string, string> = {
  ada: '$2b$12$Q9vWf3kz1mYp0aLh8TnR2u3xQe9s5dJb1wK7cZr4yHn6vBt0pXlEe',
  sam: '$2b$12$7hKs2PqW9eLx4Nc1Vb8Zr.6mTq3yUa0iFg5Jd2Ks7Lw9Ob1Rp4Cu',
  lee: '$2b$12$Mz4Xr8Ty1Ub6Qw3Ep9Ls2.Kd7Hf0Jg5Nb2Vc8Az1Sx4Dq6We9RtY',
}
export const storedPassword = (u: User, mode: 'plain' | 'hash') => (mode === 'plain' ? u.password : HASH[u.name])

export interface SecState extends PracticeBase {
  view: SecView
  path: string
  addressDraft: string
  userDraft: string
  passDraft: string
  signedInAs: string | null
  attempts: number
  failedInRow: number
  lastFailed: boolean
  bypassed: boolean
  injectionBlocked: boolean
  queryMode: 'concat' | 'param'
  log: string[]
  logsViewed: boolean
  lastStatus: number
  ownershipCheck: boolean
  dbViewed: boolean
  passwordStorage: 'plain' | 'hash'
  rateLimit: boolean
  guess: { ran: boolean; cracked: boolean; blocked: boolean; lines: string[] }
  notice: string | null
}

export function initSecurity(lessonId: string): SecState {
  const base: SecState = {
    revision: 0,
    lastAction: null,
    view: 'app',
    path: '/login',
    addressDraft: '/login',
    userDraft: '',
    passDraft: '',
    signedInAs: null,
    attempts: 0,
    failedInRow: 0,
    lastFailed: false,
    bypassed: false,
    injectionBlocked: false,
    queryMode: 'concat',
    log: [],
    logsViewed: false,
    lastStatus: 200,
    ownershipCheck: false,
    dbViewed: false,
    passwordStorage: 'plain',
    rateLimit: false,
    guess: { ran: false, cracked: false, blocked: false, lines: [] },
    notice: null,
  }
  if (lessonId === 'sec-access-control') return { ...base, signedInAs: 'sam', path: '/home', addressDraft: '/home', queryMode: 'param' }
  if (lessonId === 'sec-passwords') return { ...base, queryMode: 'param' }
  return base
}

const TAUTOLOGY = /'\s*or\s+('?)(\w+)\1\s*=\s*('?)\2\3?/i
const COMMENT = /'\s*(--|#)/

function login(s: SecState): Partial<SecState> {
  const u = s.userDraft
  const p = s.passDraft
  const attempts = s.attempts + 1
  if (s.rateLimit && s.failedInRow >= 5) {
    return { attempts, lastStatus: 429, lastFailed: true, bypassed: false, notice: 'Too many attempts. Try again in 15 minutes.', log: [...s.log, `429 POST /login — locked after 5 failed attempts`] }
  }
  const looksInjected = /'/.test(u + p) && (TAUTOLOGY.test(u + p) || COMMENT.test(u + p))
  if (s.queryMode === 'concat') {
    const sql = `SELECT * FROM users WHERE name = '${u}' AND password = '${p}'`
    const log = [...s.log, sql]
    let who: User | undefined
    if (COMMENT.test(u)) who = USERS.find((x) => x.name === u.split("'")[0]) ?? (TAUTOLOGY.test(u) ? USERS[0] : undefined)
    else if (TAUTOLOGY.test(u) || TAUTOLOGY.test(p)) who = USERS[0]
    else if ((u + p).includes("'")) {
      return { attempts, log: [...log, 'ERROR: syntax error at or near "\'" — the quote ended the string early'], lastStatus: 500, lastFailed: true, bypassed: false, notice: 'Something went wrong (500).' }
    } else who = USERS.find((x) => x.name === u && x.password === p)
    if (who) {
      return { attempts, log, signedInAs: who.name, path: '/home', addressDraft: '/home', lastStatus: 200, lastFailed: false, failedInRow: 0, bypassed: looksInjected, notice: null }
    }
    return { attempts, log, lastStatus: 401, lastFailed: true, failedInRow: s.failedInRow + 1, bypassed: false, notice: 'Invalid username or password.' }
  }
  const log = [...s.log, `SELECT * FROM users WHERE name = ? AND password_hash matches ?   params: [${JSON.stringify(u)}, (hidden)]`]
  const who = USERS.find((x) => x.name === u && x.password === p)
  if (who) return { attempts, log, signedInAs: who.name, path: '/home', addressDraft: '/home', lastStatus: 200, lastFailed: false, failedInRow: 0, bypassed: false, notice: null }
  return {
    attempts,
    log,
    lastStatus: 401,
    lastFailed: true,
    failedInRow: s.failedInRow + 1,
    bypassed: false,
    injectionBlocked: s.injectionBlocked || looksInjected,
    notice: 'Invalid username or password.',
  }
}

function go(s: SecState, raw: string): Partial<SecState> {
  const path = raw.trim().replace(/^https?:\/\/[^/]+/, '') || '/'
  const log = (status: number) => [...s.log, `${status} GET ${path}${s.signedInAs ? `  (signed in as ${s.signedInAs})` : ''}`]
  if (path === '/login') return { path, addressDraft: path, lastStatus: 200, log: log(200) }
  if (!s.signedInAs) return { path: '/login', addressDraft: '/login', lastStatus: 401, log: log(401), notice: 'Please sign in first.' }
  if (path === '/home' || path === '/') return { path: '/home', addressDraft: '/home', lastStatus: 200, log: log(200) }
  const m = /^\/invoices\/(\d+)$/.exec(path)
  if (m) {
    const inv = INVOICES[Number(m[1])]
    if (!inv) return { path, addressDraft: path, lastStatus: 404, log: log(404) }
    if (s.ownershipCheck && inv.owner !== s.signedInAs) return { path, addressDraft: path, lastStatus: 403, log: log(403) }
    return { path, addressDraft: path, lastStatus: 200, log: log(200) }
  }
  return { path, addressDraft: path, lastStatus: 404, log: log(404) }
}

const GUESSES = ['123456', 'qwerty', 'letmein', 'iloveyou', 'password', 'password1', 'monkey', 'dragon']

function guessAttack(s: SecState): Partial<SecState> {
  const target = USERS[1]
  const lines: string[] = [`$ ./guess.sh --user ${target.name} --list common-passwords.txt`]
  let failed = s.failedInRow
  for (const g of GUESSES) {
    if (s.rateLimit && failed >= 5) {
      lines.push(`  ✗ blocked: 429 Too Many Requests — account locked for 15 minutes`)
      return { guess: { ran: true, cracked: false, blocked: true, lines }, failedInRow: failed, attempts: s.attempts + lines.length - 1, log: [...s.log, '429 POST /login — rate limit stopped a guessing script'] }
    }
    if (g === target.password) {
      lines.push(`  ✓ ${g}  → signed in as ${target.name}`)
      return { guess: { ran: true, cracked: true, blocked: false, lines }, failedInRow: 0, attempts: s.attempts + lines.length - 1, log: [...s.log, `200 POST /login — ${target.name} signed in after ${lines.length - 1} guesses`] }
    }
    lines.push(`  ✗ ${g}`)
    failed++
  }
  lines.push('  no match in the list')
  return { guess: { ran: true, cracked: false, blocked: false, lines }, failedInRow: failed }
}

/** Deploying a fix restarts the server, which signs everyone out. */
const redeploy = (s: SecState, patch: Partial<SecState>, what: string): Partial<SecState> => ({
  ...patch,
  signedInAs: null,
  path: '/login',
  addressDraft: '/login',
  bypassed: false,
  notice: `Server redeployed: ${what}. Everyone was signed out.`,
  log: [...s.log, `— redeployed: ${what} —`],
})

export function reduceSecurity(s: SecState, a: PracticeAction): SecState {
  switch (a.target) {
    case SEC_T.viewApp:
      return done(s, a, { view: 'app' })
    case SEC_T.viewCode:
      return done(s, a, { view: 'code' })
    case SEC_T.viewDb:
      return done(s, a, { view: 'db', dbViewed: true })
    case SEC_T.viewLogs:
      return done(s, a, { view: 'logs', logsViewed: true })
    case SEC_T.user:
      return a.type === 'set_text' ? { ...s, userDraft: (a.value ?? '').slice(0, 80), revision: s.revision + 1, lastAction: null } : done(s, a, {})
    case SEC_T.pass:
      return a.type === 'set_text' ? { ...s, passDraft: (a.value ?? '').slice(0, 80), revision: s.revision + 1, lastAction: null } : done(s, a, {})
    case SEC_T.address:
      if (a.type === 'set_text') return { ...s, addressDraft: (a.value ?? '').slice(0, 120), revision: s.revision + 1, lastAction: null }
      if (a.type === 'run') return done(s, a, { ...go(s, a.value ?? s.addressDraft), view: 'app', notice: null })
      return done(s, a, {})
    case SEC_T.go:
      return done(s, a, { ...go(s, s.addressDraft), view: 'app', notice: null })
    case SEC_T.submit:
      if (s.signedInAs) return done(s, a, {}, false, 'You’re already signed in. Sign out first.')
      return done(s, a, login(s))
    case SEC_T.logout:
      return done(s, a, { signedInAs: null, path: '/login', addressDraft: '/login', bypassed: false, notice: null })
    case SEC_T.fixParam:
      return done(s, a, redeploy(s, { queryMode: 'param' }, 'the login query now uses parameters'))
    case SEC_T.fixConcat:
      return done(s, a, redeploy(s, { queryMode: 'concat' }, 'the login query is built from strings again'))
    case SEC_T.fixOwnership:
      return done(s, a, { ownershipCheck: !s.ownershipCheck, notice: `Server redeployed: invoice owner check ${s.ownershipCheck ? 'removed' : 'added'}.`, log: [...s.log, `— redeployed: owner check ${s.ownershipCheck ? 'off' : 'on'} —`] })
    case SEC_T.fixHash:
      return done(s, a, { passwordStorage: s.passwordStorage === 'plain' ? 'hash' : 'plain', log: [...s.log, '— migrated stored passwords —'] })
    case SEC_T.fixRateLimit:
      return done(s, a, { rateLimit: !s.rateLimit, failedInRow: 0, log: [...s.log, `— redeployed: rate limit ${s.rateLimit ? 'off' : 'on'} —`] })
    case SEC_T.guess:
      return done(s, a, guessAttack(s))
    default:
      return done(s, a, {}, false, 'That control isn’t part of this lab.')
  }
}

export function securityFields(s: SecState): FieldMap {
  const inv = /^\/invoices\/(\d+)$/.exec(s.path)
  const n = inv ? Number(inv[1]) : 0
  const showing = s.lastStatus === 200 && inv && INVOICES[n] ? n : 0
  return {
    view: s.view,
    'login.attempts': s.attempts,
    'login.signedInAs': s.signedInAs,
    'login.lastFailed': s.lastFailed,
    'login.bypassed': s.bypassed,
    'login.injectionBlocked': s.injectionBlocked,
    'code.queryMode': s.queryMode,
    'logs.viewed': s.logsViewed,
    'invoice.viewing': showing,
    'invoice.leak': showing > 0 && INVOICES[showing].owner !== s.signedInAs,
    lastStatus: s.lastStatus,
    'code.ownershipCheck': s.ownershipCheck,
    'db.viewed': s.dbViewed,
    'code.passwordStorage': s.passwordStorage,
    'code.rateLimit': s.rateLimit,
    'guess.ran': s.guess.ran,
    'guess.cracked': s.guess.cracked,
    'guess.blocked': s.guess.blocked,
  }
}

const VIEW_OF: Record<string, SecView> = {
  [SEC_T.user]: 'app',
  [SEC_T.pass]: 'app',
  [SEC_T.submit]: 'app',
  [SEC_T.logout]: 'app',
  [SEC_T.address]: 'app',
  [SEC_T.go]: 'app',
  [SEC_T.fixParam]: 'code',
  [SEC_T.fixConcat]: 'code',
  [SEC_T.fixOwnership]: 'code',
  [SEC_T.fixHash]: 'code',
  [SEC_T.fixRateLimit]: 'code',
  [SEC_T.guess]: 'db',
}
const TAB: Record<SecView, string> = { app: SEC_T.viewApp, code: SEC_T.viewCode, db: SEC_T.viewDb, logs: SEC_T.viewLogs }

export function securityGuide(step: LessonStep, s: SecState): { target: string; action: GhostAction } | null {
  const want = VIEW_OF[step.target]
  if (want && want !== s.view) return pointAtTab(TAB[want])
  if ((step.target === SEC_T.user || step.target === SEC_T.submit) && s.signedInAs) return pointAtTab(SEC_T.logout)
  return null
}
