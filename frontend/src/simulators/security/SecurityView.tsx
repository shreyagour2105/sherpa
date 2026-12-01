import { SEC_T } from '@sherpa/shared'
import type { ReactNode } from 'react'
import { btn, primary, ring, tabCls } from '../practice/styles'
import type { PracticeViewProps } from '../practice/types'
import { SimFrame } from '../practice/ui'
import { INVOICES, USERS, storedPassword, type SecState, type SecView } from './securityModel'

const TABS: [SecView, string, string][] = [
  ['app', SEC_T.viewApp, 'App'],
  ['code', SEC_T.viewCode, 'Server code'],
  ['db', SEC_T.viewDb, 'Database'],
  ['logs', SEC_T.viewLogs, 'Logs'],
]
const field =
  'w-full rounded-md border border-[#252923]/25 bg-white px-2.5 py-1.5 text-sm outline-none focus-visible:border-[#56764B] focus-visible:ring-2 focus-visible:ring-[#56764B]/30'

function Code({ children }: { children: ReactNode }) {
  return <pre className="overflow-x-auto rounded bg-[#1f231e] p-3 font-mono text-[12px] leading-relaxed text-[#e8e4d8]">{children}</pre>
}

export function SecurityView({ state, onAction, highlightedTarget }: PracticeViewProps<SecState>) {
  const hl = (id: string) => ring(highlightedTarget === id)
  const click = (target: string) => () => onAction({ type: 'click', target })
  const inv = /^\/invoices\/(\d+)$/.exec(state.path)
  const invoice = inv ? INVOICES[Number(inv[1])] : undefined
  const choice = (on: boolean, target: string, label: string, sub: string) => (
    <button type="button" aria-pressed={on} data-sherpa-target={target} onClick={click(target)} className={`flex w-full cursor-pointer items-start gap-2 rounded-md border px-3 py-2 text-left text-xs ${on ? 'border-[#2f6b3a] bg-[#CEDCC5]/50' : 'border-[#252923]/15 bg-white hover:bg-[#F4F2EC]'} ${hl(target)}`}>
      <span aria-hidden="true" className="mt-0.5">{on ? '●' : '○'}</span>
      <span>
        <span className="font-semibold">{label}</span>
        <span className="block text-[#252923]/75">{sub}</span>
      </span>
    </button>
  )
  return (
    <SimFrame title="Practice lab — a made-up invoices app" note="a deliberately vulnerable app that runs only inside this page">
      <div className="flex min-w-0 flex-1 flex-col">
        <div role="tablist" aria-label="Lab views" className="flex shrink-0 border-b border-[#252923]/10 px-2">
          {TABS.map(([v, t, label]) => (
            <button key={v} type="button" role="tab" aria-selected={state.view === v} data-sherpa-target={t} onClick={click(t)} className={`${tabCls(state.view === v)} ${hl(t)}`}>
              {label}
            </button>
          ))}
        </div>
        <div className="min-h-0 flex-1 overflow-auto p-3">
          {state.view === 'app' && (
            <div className="mx-auto max-w-xl rounded-lg border border-[#252923]/15 bg-white">
              <form
                className="flex items-center gap-2 border-b border-[#252923]/10 bg-[#FAF9F5] px-3 py-2"
                onSubmit={(e) => {
                  e.preventDefault()
                  onAction({ type: 'click', target: SEC_T.go })
                }}
              >
                <span className="font-mono text-[11px] text-[#252923]/75">invoices.test</span>
                <input aria-label="Address" data-sherpa-target={SEC_T.address} value={state.addressDraft} onChange={(e) => onAction({ type: 'set_text', target: SEC_T.address, value: e.target.value })} className={`min-w-0 flex-1 rounded border border-[#252923]/20 bg-white px-2 py-0.5 font-mono text-[12px] ${hl(SEC_T.address)}`} />
                <button type="submit" data-sherpa-target={SEC_T.go} className={`${btn} ${hl(SEC_T.go)}`}>
                  Go
                </button>
                <span className={`rounded px-1.5 font-mono text-[11px] ${state.lastStatus >= 400 ? 'bg-[#f6d9d3] text-[#7a2a1c]' : 'bg-[#CEDCC5] text-[#2f4a27]'}`}>{state.lastStatus}</span>
              </form>
              <div className="p-5" data-sherpa-reveal="page">
                {state.notice && <p className="mb-3 rounded bg-[#f3e6c8] px-3 py-1.5 text-xs text-[#5c4413]">{state.notice}</p>}
                {state.path === '/login' || !state.signedInAs ? (
                  <form
                    className="space-y-3"
                    onSubmit={(e) => {
                      e.preventDefault()
                      onAction({ type: 'click', target: SEC_T.submit })
                    }}
                  >
                    <h2 className="font-serif text-xl">Sign in to Invoices (practice)</h2>
                    <label className="block text-xs font-medium">
                      Username
                      <input autoComplete="off" data-sherpa-target={SEC_T.user} value={state.userDraft} onChange={(e) => onAction({ type: 'set_text', target: SEC_T.user, value: e.target.value })} className={`${field} mt-1 font-mono ${hl(SEC_T.user)}`} />
                    </label>
                    <label className="block text-xs font-medium">
                      Password <span className="font-normal text-[#252923]/75">(practice only — never type a real password here)</span>
                      <input type="password" autoComplete="off" data-sherpa-target={SEC_T.pass} value={state.passDraft} onChange={(e) => onAction({ type: 'set_text', target: SEC_T.pass, value: e.target.value })} className={`${field} mt-1 font-mono ${hl(SEC_T.pass)}`} />
                    </label>
                    <button type="submit" data-sherpa-target={SEC_T.submit} className={`${primary} ${hl(SEC_T.submit)}`}>
                      Sign in
                    </button>
                  </form>
                ) : (
                  <div>
                    <div className="mb-3 flex items-center justify-between">
                      <p className="text-sm">
                        Signed in as <strong>{state.signedInAs}</strong>
                        {USERS.find((u) => u.name === state.signedInAs)?.role === 'admin' && <span className="ml-2 rounded bg-[#f6d9d3] px-1.5 text-[11px] text-[#7a2a1c]">admin</span>}
                      </p>
                      <button type="button" data-sherpa-target={SEC_T.logout} onClick={click(SEC_T.logout)} className={`${btn} ${hl(SEC_T.logout)}`}>
                        Sign out
                      </button>
                    </div>
                    {state.path === '/home' && (
                      <p className="text-sm text-[#252923]/80">
                        Welcome back. Your invoices live at addresses like <code className="font-mono">/invoices/1042</code>.
                      </p>
                    )}
                    {inv && (
                      state.lastStatus === 403 ? (
                        <p className="text-sm"><strong>403 Forbidden.</strong> This invoice belongs to another account.</p>
                      ) : invoice ? (
                        <div className="rounded border border-[#252923]/15 p-3 text-sm">
                          <p className="font-semibold">Invoice #{inv[1]}</p>
                          <p>Customer: {invoice.owner}</p>
                          <p>{invoice.item} — {invoice.amount}</p>
                          {invoice.owner !== state.signedInAs && <p className="mt-2 rounded bg-[#f6d9d3] px-2 py-1 text-xs text-[#7a2a1c]">This isn’t your invoice — the server showed it anyway.</p>}
                        </div>
                      ) : (
                        <p className="text-sm"><strong>404.</strong> No such invoice.</p>
                      )
                    )}
                  </div>
                )}
              </div>
            </div>
          )}
          {state.view === 'code' && (
            <div className="space-y-4 text-xs">
              <section>
                <h3 className="mb-1 font-semibold">POST /login — how the query is built</h3>
                <Code>
                  {state.queryMode === 'concat'
                    ? "const sql = \"SELECT * FROM users WHERE name = '\" + name + \"' AND password = '\" + password + \"'\"\ndb.query(sql)"
                    : "db.query('SELECT * FROM users WHERE name = ? AND password_hash matches ?', [name, password])"}
                </Code>
                <div className="mt-2 grid gap-2 sm:grid-cols-2">
                  {choice(state.queryMode === 'concat', SEC_T.fixConcat, 'Build the query from strings', 'User input becomes part of the SQL text.')}
                  {choice(state.queryMode === 'param', SEC_T.fixParam, 'Use a parameterised query', 'Input is sent separately and is only ever data.')}
                </div>
              </section>
              <section>
                <h3 className="mb-1 font-semibold">GET /invoices/:id</h3>
                <Code>{state.ownershipCheck ? "const inv = db.invoice(id)\nif (inv.owner !== session.user) return res.status(403)\nres.render(inv)" : 'const inv = db.invoice(id)\nres.render(inv)'}</Code>
                <div className="mt-2">{choice(state.ownershipCheck, SEC_T.fixOwnership, 'Check the invoice belongs to the signed-in user', 'Deny access (403) to anyone else’s invoice.')}</div>
              </section>
              <section>
                <h3 className="mb-1 font-semibold">Accounts</h3>
                <div className="grid gap-2 sm:grid-cols-2">
                  {choice(state.passwordStorage === 'hash', SEC_T.fixHash, 'Store password hashes (bcrypt)', 'Keep a slow, salted one-way hash instead of the password.')}
                  {choice(state.rateLimit, SEC_T.fixRateLimit, 'Limit sign-in attempts', 'Lock an account for 15 minutes after 5 failures.')}
                </div>
              </section>
            </div>
          )}
          {state.view === 'db' && (
            <div className="space-y-3 text-xs">
              <h3 className="font-semibold">Table: users</h3>
              <table className="w-full text-left font-mono text-[12px]">
                <thead>
                  <tr className="border-b border-[#252923]/15 text-[#252923]/75">
                    <th className="py-1 pr-3 font-medium">name</th>
                    <th className="py-1 pr-3 font-medium">role</th>
                    <th className="py-1 font-medium">{state.passwordStorage === 'plain' ? 'password' : 'password_hash'}</th>
                  </tr>
                </thead>
                <tbody>
                  {USERS.map((u) => (
                    <tr key={u.name} className="border-b border-[#252923]/5">
                      <td className="py-1 pr-3">{u.name}</td>
                      <td className="py-1 pr-3">{u.role}</td>
                      <td className={`max-w-[16rem] truncate py-1 ${state.passwordStorage === 'plain' ? 'text-[#9a3412]' : ''}`}>{storedPassword(u, state.passwordStorage)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              <div className="rounded border border-[#252923]/15 bg-[#FAF9F5] p-3">
                <p className="mb-2 font-semibold">Attacker’s view: a password-guessing script</p>
                <button type="button" data-sherpa-target={SEC_T.guess} onClick={click(SEC_T.guess)} className={`${btn} ${hl(SEC_T.guess)}`}>
                  ▶ Run the password-guessing script against “sam”
                </button>
                {state.guess.lines.length > 0 && (
                  <pre className="mt-2 rounded bg-[#1f231e] p-2 font-mono text-[12px] text-[#e8e4d8]" data-sherpa-reveal="script">
                    {state.guess.lines.join('\n')}
                  </pre>
                )}
              </div>
            </div>
          )}
          {state.view === 'logs' && (
            <div className="text-xs">
              <h3 className="mb-1 font-semibold">Server log (newest last)</h3>
              <pre className="min-h-[8rem] rounded bg-[#1f231e] p-3 font-mono text-[12px] leading-relaxed whitespace-pre-wrap text-[#e8e4d8]" data-sherpa-reveal="log">
                {state.log.length ? state.log.slice(-30).join('\n') : '(nothing yet — try signing in)'}
              </pre>
            </div>
          )}
        </div>
      </div>
    </SimFrame>
  )
}
