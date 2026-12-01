import { GH_LABELS, GH_TARGET_IDS as G, type GhAction, type GhLabel, type GhState, type GhTextField } from '@sherpa/shared'
import type { ReactNode } from 'react'
import {
  FILE_ORDER,
  LEARNER,
  REPO,
  comparableBranch,
  currentBranchOf,
  forkCount,
  issueOf,
  pullOf,
  starCount,
  watcherCount,
  branchOf,
} from './githubReducer'

interface Props {
  state: GhState
  onAction: (action: GhAction) => void
  highlightedTarget?: string | null
}

const FILE_TARGET: Record<string, string> = {
  'README.md': G.fileReadme,
  'src/app.js': G.fileApp,
  '.github/workflows/ci.yml': G.fileWorkflow,
  LICENSE: G.fileLicense,
}
const LABEL_TARGET: Record<GhLabel, string> = {
  bug: G.issueLabelBug,
  documentation: G.issueLabelDocs,
  'good first issue': G.issueLabelGoodFirst,
}
const LABEL_STYLE: Record<GhLabel, string> = {
  bug: 'bg-[#f6d9d3] text-[#7a2a1c]',
  documentation: 'bg-[#d6e4f0] text-[#1f4466]',
  'good first issue': 'bg-[#CEDCC5] text-[#2f4a27]',
}

const ring = (on: boolean) => (on ? 'ring-2 ring-[#56764B] ring-offset-1' : '')
const btn =
  'cursor-pointer rounded-md border border-[#252923]/20 bg-white px-2.5 py-1 text-xs font-medium text-[#252923] hover:bg-[#F4F2EC] disabled:cursor-not-allowed disabled:opacity-50'
const primary =
  'cursor-pointer rounded-md bg-[#2f6b3a] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#285c32] disabled:cursor-not-allowed disabled:opacity-50'
const input =
  'w-full rounded-md border border-[#252923]/25 bg-white px-2.5 py-1.5 text-sm outline-none focus-visible:border-[#56764B] focus-visible:ring-2 focus-visible:ring-[#56764B]/30'

function Label({ label }: { label: GhLabel }) {
  return <span className={`rounded-full px-2 py-0.5 text-[11px] font-medium ${LABEL_STYLE[label]}`}>{label}</span>
}

export function GithubSimulator({ state, onAction, highlightedTarget }: Props) {
  const hl = (id: string) => ring(highlightedTarget === id)
  const act = (a: GhAction) => () => onAction(a)
  const text = (field: GhTextField, target: string) => ({
    value: state.text[field],
    'data-sherpa-target': target,
    onChange: (e: { target: { value: string } }) => onAction({ type: 'set_text', target, field, value: e.target.value }),
  })
  const openIssues = state.issues.filter((i) => i.state === 'open').length
  const openPulls = state.pulls.filter((p) => p.status === 'open').length

  const tab = (view: 'code' | 'issues' | 'pulls' | 'actions' | 'releases', id: string, label: string, count?: number) => {
    const active =
      state.view === view ||
      (view === 'code' && state.view === 'commits') ||
      (view === 'issues' && (state.view === 'issue' || state.view === 'issue-new')) ||
      (view === 'pulls' && (state.view === 'pull' || state.view === 'pull-new')) ||
      (view === 'releases' && state.view === 'release-new')
    return (
      <button
        type="button"
        data-sherpa-target={id}
        aria-current={active ? 'page' : undefined}
        disabled={state.editing}
        title={state.editing ? 'Commit or cancel your edit first' : undefined}
        onClick={act({ type: 'navigate', target: id, view })}
        className={`-mb-px cursor-pointer border-b-2 px-3 py-2 text-sm disabled:cursor-not-allowed disabled:opacity-50 ${active ? 'border-[#c2603a] font-semibold' : 'border-transparent text-[#252923]/75 hover:text-[#252923]'} ${hl(id)}`}
      >
        {label}
        {count !== undefined && count > 0 && <span className="ml-1.5 rounded-full bg-[#252923]/10 px-1.5 text-[11px]">{count}</span>}
      </button>
    )
  }

  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-lg border border-[#252923]/15 bg-white text-[#252923]">
      <p className="shrink-0 bg-[#f3e6c8] px-3 py-1 text-[11px] text-[#5c4413]">
        Practice repository — nothing here is pushed to GitHub. A GitHub-style simulator, not affiliated with GitHub.
      </p>

      {/* Repository header */}
      <div className="shrink-0 border-b border-[#252923]/10 px-4 pt-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <p className="text-base">
            <span className="text-[#3f5a37]">{REPO.owner}</span> <span className="text-[#252923]/75">/</span>{' '}
            <span className="font-semibold text-[#3f5a37]">{REPO.name}</span>
            <span className="ml-2 rounded-full border border-[#252923]/20 px-2 py-0.5 align-middle text-[11px] text-[#252923]/70">Public</span>
          </p>
          <div className="flex items-center gap-1.5">
            <button type="button" data-sherpa-target={G.repoWatch} aria-pressed={state.watching} onClick={act({ type: 'toggle_watch', target: G.repoWatch })} className={`${btn} ${hl(G.repoWatch)}`}>
              {state.watching ? 'Unwatch' : 'Watch'} <span className="text-[#252923]/75">{watcherCount(state)}</span>
            </button>
            <button type="button" data-sherpa-target={G.repoFork} onClick={act({ type: 'fork', target: G.repoFork })} className={`${btn} ${hl(G.repoFork)}`}>
              {state.forked ? 'Forked' : 'Fork'} <span className="text-[#252923]/75">{forkCount(state)}</span>
            </button>
            <button type="button" data-sherpa-target={G.repoStar} aria-pressed={state.starred} onClick={act({ type: 'toggle_star', target: G.repoStar })} className={`${btn} ${hl(G.repoStar)}`}>
              {state.starred ? '★ Starred' : '☆ Star'} <span className="text-[#252923]/75">{starCount(state)}</span>
            </button>
          </div>
        </div>
        <nav aria-label="Repository" className="mt-2 flex flex-wrap gap-1">
          {tab('code', G.tabCode, 'Code')}
          {tab('issues', G.tabIssues, 'Issues', openIssues)}
          {tab('pulls', G.tabPulls, 'Pull requests', openPulls)}
          {tab('actions', G.tabActions, 'Actions')}
          {tab('releases', G.tabReleases, 'Releases', state.releases.length)}
        </nav>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto px-4 py-3">
        {(state.view === 'code' || state.view === 'commits') && <CodeView state={state} onAction={onAction} hl={hl} text={text} />}
        {state.view === 'issues' && <IssuesList state={state} onAction={onAction} hl={hl} />}
        {state.view === 'issue-new' && <NewIssue state={state} onAction={onAction} hl={hl} text={text} />}
        {state.view === 'issue' && <IssuePage state={state} onAction={onAction} hl={hl} text={text} />}
        {state.view === 'pulls' && <PullsList state={state} onAction={onAction} hl={hl} />}
        {state.view === 'pull-new' && <NewPull state={state} onAction={onAction} hl={hl} text={text} />}
        {state.view === 'pull' && <PullPage state={state} onAction={onAction} hl={hl} text={text} />}
        {state.view === 'actions' && <ActionsView state={state} onAction={onAction} hl={hl} />}
        {(state.view === 'releases' || state.view === 'release-new') && <ReleasesView state={state} onAction={onAction} hl={hl} text={text} />}
      </div>

      {state.lastAction?.message && (
        <p
          role="status"
          className={`shrink-0 border-t px-4 py-1.5 text-[11px] ${state.lastAction.ok ? 'border-[#252923]/10 text-[#3f5a37]' : 'border-red-200 bg-red-50 text-red-800'}`}
        >
          {state.lastAction.message}
        </p>
      )}
    </div>
  )
}

type TextProps = (field: GhTextField, target: string) => {
  value: string
  'data-sherpa-target': string
  onChange: (e: { target: { value: string } }) => void
}
interface ViewProps {
  state: GhState
  onAction: (a: GhAction) => void
  hl: (id: string) => string
  text?: TextProps
}

function Box({ children, className = '' }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-md border border-[#252923]/15 ${className}`}>{children}</div>
}

function CodeView({ state, onAction, hl, text }: ViewProps & { text: TextProps }) {
  const branch = currentBranchOf(state)
  const compare = comparableBranch(state)
  const path = state.openPath
  return (
    <div className="space-y-3">
      {compare && state.view === 'code' && !state.editing && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-md border border-[#d9c38a] bg-[#fbf5e4] px-3 py-2 text-sm">
          <span>
            <strong>{compare.name}</strong> had recent pushes
          </span>
          <button type="button" data-sherpa-target={G.compareBanner} onClick={() => onAction({ type: 'open_compare', target: G.compareBanner })} className={`${primary} ${hl(G.compareBanner)}`}>
            Compare &amp; pull request
          </button>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <div className="relative">
          <button
            type="button"
            data-sherpa-target={G.branchMenu}
            aria-expanded={state.branchMenuOpen}
            disabled={state.editing}
            title={state.editing ? 'Commit or cancel your edit before switching branches' : undefined}
            onClick={() => onAction({ type: 'toggle_branch_menu', target: G.branchMenu })}
            className={`${btn} ${hl(G.branchMenu)}`}
          >
            ⑂ {branch.name} ▾
          </button>
          {state.branchMenuOpen && (
            <div className="absolute left-0 top-full z-10 mt-1 w-72 rounded-md border border-[#252923]/20 bg-white p-2 shadow-lg">
              <label className="text-[11px] font-semibold text-[#252923]/75" htmlFor="gh-branch-input">
                Find or create a branch
              </label>
              <input id="gh-branch-input" {...text('branchName', G.branchInput)} placeholder="new-branch-name" className={`${input} mt-1 ${hl(G.branchInput)}`} />
              <ul className="mt-2 max-h-40 overflow-y-auto text-sm">
                {state.branches.map((b) => (
                  <li key={b.name}>
                    <button
                      type="button"
                      data-sherpa-target={b.name === 'main' ? G.branchOptionMain : G.branchOption}
                      onClick={() => onAction({ type: 'switch_branch', target: b.name === 'main' ? G.branchOptionMain : G.branchOption, branch: b.name })}
                      className={`w-full cursor-pointer rounded px-2 py-1 text-left hover:bg-[#F4F2EC] ${b.name === branch.name ? 'font-semibold' : ''} ${b.name === 'main' ? hl(G.branchOptionMain) : ''}`}
                    >
                      {b.name === branch.name ? '✓ ' : ''}
                      {b.name}
                    </button>
                  </li>
                ))}
              </ul>
              {state.text.branchName.trim() && !branchOf(state, state.text.branchName.trim()) && (
                <button type="button" data-sherpa-target={G.branchCreate} onClick={() => onAction({ type: 'create_branch', target: G.branchCreate })} className={`${btn} mt-2 w-full ${hl(G.branchCreate)}`}>
                  Create branch: <strong>{state.text.branchName.trim()}</strong> from {branch.name}
                </button>
              )}
            </div>
          )}
        </div>
        <span className="text-xs text-[#252923]/70">{state.branches.length} branches</span>
        <button
          type="button"
          data-sherpa-target={G.codeHistory}
          disabled={state.editing}
          title={state.editing ? 'Commit or cancel your edit first' : undefined}
          onClick={() => onAction({ type: 'view_history', target: G.codeHistory })}
          className={`ml-auto cursor-pointer text-xs font-medium text-[#3f5a37] hover:underline disabled:cursor-not-allowed disabled:opacity-50 ${hl(G.codeHistory)}`}
        >
          🕓 {branch.commits.length} commits
        </button>
        <div className="relative">
          <button type="button" data-sherpa-target={G.codeMenu} aria-expanded={state.codeMenuOpen} onClick={() => onAction({ type: 'toggle_code_menu', target: G.codeMenu })} className={`${primary} ${hl(G.codeMenu)}`}>
            Code ▾
          </button>
          {state.codeMenuOpen && (
            <div className="absolute right-0 top-full z-10 mt-1 w-80 rounded-md border border-[#252923]/20 bg-white p-3 shadow-lg">
              <p className="text-xs font-semibold">Clone with HTTPS</p>
              <div className="mt-1.5 flex gap-1.5">
                <input readOnly value={REPO.cloneUrl} aria-label="Clone URL" className={`${input} font-mono text-[11px]`} />
                <button
                  type="button"
                  data-sherpa-target={G.codeCloneCopy}
                  onClick={() => {
                    onAction({ type: 'copy_clone_url', target: G.codeCloneCopy })
                    // Embedded previews may block the clipboard; the lesson doesn't depend on it.
                    try {
                      void navigator.clipboard?.writeText(REPO.cloneUrl).catch(() => undefined)
                    } catch {
                      /* clipboard unavailable */
                    }
                  }}
                  className={`${btn} ${hl(G.codeCloneCopy)}`}
                >
                  {state.cloneCopied ? 'Copied' : 'Copy'}
                </button>
              </div>
              <p className="mt-2 text-[11px] text-[#252923]/70">
                Then in a terminal: <code className="font-mono">git clone &lt;url&gt;</code>. This practice URL isn’t a real repository.
              </p>
            </div>
          )}
        </div>
      </div>

      {state.view === 'commits' ? (
        <Box>
          <p className="border-b border-[#252923]/10 bg-[#F4F2EC] px-3 py-2 text-xs font-semibold">Commits on {branch.name}</p>
          <ol>
            {[...branch.commits].reverse().map((c) => (
              <li key={c.id} className="flex items-center justify-between gap-3 border-b border-[#252923]/10 px-3 py-2 text-sm last:border-0">
                <span>
                  {c.message}
                  <span className="ml-2 text-xs text-[#252923]/70">by {c.author}</span>
                </span>
                <code className="font-mono text-xs text-[#252923]/70">{c.id}</code>
              </li>
            ))}
          </ol>
        </Box>
      ) : path ? (
        <FileView state={state} onAction={onAction} hl={hl} text={text} />
      ) : (
        <>
          <Box>
            <p className="border-b border-[#252923]/10 bg-[#F4F2EC] px-3 py-2 text-xs">
              <strong>{branch.commits.at(-1)?.author}</strong> {branch.commits.at(-1)?.message}
            </p>
            <ul>
              {FILE_ORDER.filter((p) => branch.files[p] !== undefined).map((p) => (
                <li key={p} className="border-b border-[#252923]/10 last:border-0">
                  <button
                    type="button"
                    data-sherpa-target={FILE_TARGET[p]}
                    onClick={() => onAction({ type: 'open_file', target: FILE_TARGET[p], path: p })}
                    className={`w-full cursor-pointer px-3 py-1.5 text-left font-mono text-sm text-[#1f4466] hover:bg-[#F4F2EC] hover:underline ${hl(FILE_TARGET[p])}`}
                  >
                    📄 {p}
                  </button>
                </li>
              ))}
            </ul>
          </Box>
          <Box className="p-4">
            <p className="mb-2 text-xs font-semibold text-[#252923]/75">README.md</p>
            <pre className="whitespace-pre-wrap font-sans text-sm leading-relaxed">{branch.files['README.md']}</pre>
          </Box>
        </>
      )}
    </div>
  )
}

function FileView({ state, onAction, hl, text }: ViewProps & { text: TextProps }) {
  const branch = currentBranchOf(state)
  const path = state.openPath!
  return (
    <Box>
      <div className="flex items-center justify-between gap-2 border-b border-[#252923]/10 bg-[#F4F2EC] px-3 py-2">
        <div className="flex items-center gap-2 text-sm">
          <button
            type="button"
            data-sherpa-target={G.fileClose}
            disabled={state.editing}
            title={state.editing ? 'Commit or cancel your edit first' : undefined}
            onClick={() => onAction({ type: 'close_file', target: G.fileClose })}
            className={`cursor-pointer text-[#3f5a37] hover:underline disabled:cursor-not-allowed disabled:no-underline disabled:opacity-60 ${hl(G.fileClose)}`}
          >
            {REPO.name}
          </button>
          <span className="text-[#252923]/75">/</span>
          <span className="font-mono font-semibold">{path}</span>
          <span className="text-xs text-[#252923]/70">on {branch.name}</span>
        </div>
        {!state.editing && (
          <button type="button" data-sherpa-target={G.fileEdit} onClick={() => onAction({ type: 'start_edit', target: G.fileEdit })} aria-label="Edit this file" className={`${btn} ${hl(G.fileEdit)}`}>
            ✎ Edit
          </button>
        )}
      </div>
      {state.editing ? (
        <div className="space-y-2 p-3">
          <label htmlFor="gh-editor" className="text-xs text-[#252923]/75">
            Editing <span className="font-mono">{path}</span> on <strong>{branch.name}</strong>
            {branch.name === 'main' && <span className="ml-2 text-[#7a2a1c]">— you’re editing main directly</span>}
          </label>
          <textarea id="gh-editor" rows={10} spellCheck={false} {...text('editorDraft', G.editor)} className={`${input} font-mono text-xs leading-relaxed ${hl(G.editor)}`} />
          <div className="flex justify-end gap-2">
            <button type="button" data-sherpa-target={G.editorCancel} onClick={() => onAction({ type: 'cancel_edit', target: G.editorCancel })} className={btn}>
              Cancel changes
            </button>
            <button
              type="button"
              data-sherpa-target={G.commitOpen}
              disabled={state.text.editorDraft === (branch.files[path] ?? '')}
              title={state.text.editorDraft === (branch.files[path] ?? '') ? 'Change the file first' : undefined}
              onClick={() => onAction({ type: 'open_commit_dialog', target: G.commitOpen })}
              className={`${primary} ${hl(G.commitOpen)}`}
            >
              Commit changes…
            </button>
          </div>
          {state.commitDialogOpen && (
            <div role="dialog" aria-label="Commit changes" className="rounded-md border border-[#252923]/20 bg-[#FAF9F5] p-3">
              <label htmlFor="gh-commit-msg" className="text-xs font-semibold">
                Commit message
              </label>
              <input id="gh-commit-msg" {...text('commitMessage', G.commitMessage)} placeholder={`Update ${path}`} className={`${input} mt-1 ${hl(G.commitMessage)}`} />
              <p className="mt-1.5 text-[11px] text-[#252923]/70">
                Commits directly to <strong>{branch.name}</strong>. Say <em>why</em>, e.g. “Fix typo in README”.
              </p>
              <div className="mt-2 flex justify-end gap-2">
                <button type="button" data-sherpa-target={G.commitCancel} onClick={() => onAction({ type: 'cancel_commit', target: G.commitCancel })} className={btn}>
                  Cancel
                </button>
                <button type="button" data-sherpa-target={G.commitConfirm} onClick={() => onAction({ type: 'commit', target: G.commitConfirm })} className={`${primary} ${hl(G.commitConfirm)}`}>
                  Commit changes
                </button>
              </div>
            </div>
          )}
        </div>
      ) : (
        <pre className="overflow-x-auto p-3 font-mono text-xs leading-relaxed">
          {(branch.files[path] ?? '').split('\n').map((line, i) => (
            <div key={i} className="flex">
              <span className="w-8 shrink-0 select-none pr-3 text-right text-[#252923]/75">{i + 1}</span>
              <span>{line}</span>
            </div>
          ))}
        </pre>
      )}
    </Box>
  )
}

function IssuesList({ state, onAction, hl }: ViewProps) {
  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <button type="button" data-sherpa-target={G.issuesNew} onClick={() => onAction({ type: 'new_issue', target: G.issuesNew })} className={`${primary} ${hl(G.issuesNew)}`}>
          New issue
        </button>
      </div>
      <Box>
        <ul>
          {[...state.issues].reverse().map((i) => {
            const target = i.number === 1 ? G.issuesItemOne : G.issuesItem
            return (
              <li key={i.number} className="border-b border-[#252923]/10 last:border-0">
                <button
                  type="button"
                  data-sherpa-target={target}
                  onClick={() => onAction({ type: 'open_issue', target, number: i.number })}
                  className={`flex w-full cursor-pointer flex-wrap items-center gap-2 px-3 py-2 text-left hover:bg-[#F4F2EC] ${i.number === 1 ? hl(G.issuesItemOne) : ''}`}
                >
                  <span className={i.state === 'open' ? 'text-[#2f6b3a]' : 'text-[#6b3fa0]'}>{i.state === 'open' ? '◎' : '✓'}</span>
                  <span className="font-medium">{i.title}</span>
                  {i.labels.map((l) => (
                    <Label key={l} label={l} />
                  ))}
                  <span className="ml-auto text-xs text-[#252923]/70">
                    #{i.number} · {i.state}
                    {i.assignee ? ` · assigned to ${i.assignee}` : ''}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      </Box>
    </div>
  )
}

function NewIssue({ state, onAction, hl, text }: ViewProps & { text: TextProps }) {
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_220px]">
      <div className="space-y-2">
        <label htmlFor="gh-issue-title" className="text-sm font-semibold">
          Title
        </label>
        <input id="gh-issue-title" {...text('issueTitle', G.issueTitle)} placeholder="What’s wrong, in one line" className={`${input} ${hl(G.issueTitle)}`} />
        <label htmlFor="gh-issue-body" className="text-sm font-semibold">
          Description
        </label>
        <textarea id="gh-issue-body" rows={5} {...text('issueBody', G.issueBody)} placeholder="Steps, what you expected, what happened" className={`${input} ${hl(G.issueBody)}`} />
        <div className="flex justify-end">
          <button type="button" data-sherpa-target={G.issueSubmit} onClick={() => onAction({ type: 'submit_issue', target: G.issueSubmit })} className={`${primary} ${hl(G.issueSubmit)}`}>
            Submit new issue
          </button>
        </div>
      </div>
      <aside className="space-y-3 text-sm">
        <div>
          <p className="text-xs font-semibold text-[#252923]/75">Assignees</p>
          <button type="button" data-sherpa-target={G.issueAssignSelf} aria-pressed={state.newIssueAssigned} onClick={() => onAction({ type: 'assign_self', target: G.issueAssignSelf })} className={`mt-1 cursor-pointer text-xs text-[#3f5a37] hover:underline ${hl(G.issueAssignSelf)}`}>
            {state.newIssueAssigned ? `✓ ${LEARNER} (click to unassign)` : 'No one — assign yourself'}
          </button>
        </div>
        <div className="relative">
          <button type="button" data-sherpa-target={G.issueLabels} aria-expanded={state.labelMenuOpen} onClick={() => onAction({ type: 'toggle_label_menu', target: G.issueLabels })} className={`cursor-pointer text-xs font-semibold text-[#252923]/75 hover:text-[#3f5a37] ${hl(G.issueLabels)}`}>
            Labels ⚙
          </button>
          <div className="mt-1 flex flex-wrap gap-1">
            {state.newIssueLabels.length ? state.newIssueLabels.map((l) => <Label key={l} label={l} />) : <span className="text-xs text-[#252923]/70">None yet</span>}
          </div>
          {state.labelMenuOpen && (
            <ul className="absolute left-0 top-6 z-10 w-52 rounded-md border border-[#252923]/20 bg-white p-1 shadow-lg">
              {GH_LABELS.map((l) => (
                <li key={l}>
                  <button
                    type="button"
                    data-sherpa-target={LABEL_TARGET[l]}
                    aria-pressed={state.newIssueLabels.includes(l)}
                    onClick={() => onAction({ type: 'toggle_label', target: LABEL_TARGET[l], label: l })}
                    className={`flex w-full cursor-pointer items-center gap-2 rounded px-2 py-1 text-left text-xs hover:bg-[#F4F2EC] ${hl(LABEL_TARGET[l])}`}
                  >
                    <span className="w-3">{state.newIssueLabels.includes(l) ? '✓' : ''}</span>
                    <Label label={l} />
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>
      </aside>
    </div>
  )
}

function IssuePage({ state, onAction, hl, text }: ViewProps & { text: TextProps }) {
  const issue = issueOf(state, state.openIssue)
  if (!issue) return <p className="text-sm">Issue not found.</p>
  return (
    <div className="space-y-3">
      <h3 className="text-lg font-semibold">
        {issue.title} <span className="font-normal text-[#252923]/75">#{issue.number}</span>
      </h3>
      <div className="flex flex-wrap items-center gap-2 text-sm">
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold text-white ${issue.state === 'open' ? 'bg-[#2f6b3a]' : 'bg-[#6b3fa0]'}`}>{issue.state === 'open' ? 'Open' : 'Closed'}</span>
        {issue.labels.map((l) => (
          <Label key={l} label={l} />
        ))}
        <span className="text-xs text-[#252923]/70">{issue.assignee ? `Assigned to ${issue.assignee}` : 'No assignee'}</span>
        {issue.closedByPull && <span className="text-xs text-[#252923]/70">· closed by pull request #{issue.closedByPull}</span>}
      </div>
      <Box className="p-3 text-sm">{issue.body || <em className="text-[#252923]/70">No description.</em>}</Box>
      {issue.comments.map((c, i) => (
        <Box key={i} className="p-3 text-sm">
          <strong>You</strong> commented: {c}
        </Box>
      ))}
      {issue.state === 'open' && (
        <div className="space-y-2">
          <label htmlFor="gh-issue-comment" className="text-xs font-semibold">
            Add a comment
          </label>
          <textarea id="gh-issue-comment" rows={2} {...text('issueComment', G.issueComment)} className={`${input} ${hl(G.issueComment)}`} />
          <div className="flex justify-end">
            <button type="button" data-sherpa-target={G.issueClose} onClick={() => onAction({ type: 'close_issue', target: G.issueClose })} className={`${btn} ${hl(G.issueClose)}`}>
              {state.text.issueComment.trim() ? 'Close with comment' : 'Close issue'}
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

function PullsList({ state, onAction, hl }: ViewProps) {
  return (
    <div className="space-y-3">
      {comparableBranch(state) && (
        <div className="flex items-center justify-between rounded-md border border-[#d9c38a] bg-[#fbf5e4] px-3 py-2 text-sm">
          <span>
            <strong>{comparableBranch(state)!.name}</strong> had recent pushes
          </span>
          <button type="button" data-sherpa-target={G.compareBanner} onClick={() => onAction({ type: 'open_compare', target: G.compareBanner })} className={`${primary} ${hl(G.compareBanner)}`}>
            Compare &amp; pull request
          </button>
        </div>
      )}
      <Box>
        {state.pulls.length === 0 ? (
          <p className="p-6 text-center text-sm text-[#252923]/70">No pull requests yet. Push a branch, then compare it with main.</p>
        ) : (
          <ul>
            {[...state.pulls].reverse().map((p) => (
              <li key={p.number} className="border-b border-[#252923]/10 last:border-0">
                <button type="button" data-sherpa-target={G.pullsItem} onClick={() => onAction({ type: 'open_pull', target: G.pullsItem, number: p.number })} className={`flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left hover:bg-[#F4F2EC] ${hl(G.pullsItem)}`}>
                  <span className={p.status === 'open' ? 'text-[#2f6b3a]' : 'text-[#6b3fa0]'}>{p.status === 'open' ? '⇄' : '✓'}</span>
                  <span className="font-medium">{p.title}</span>
                  <span className="ml-auto text-xs text-[#252923]/70">
                    #{p.number} · {p.head} → {p.base} · {p.status}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Box>
    </div>
  )
}

function NewPull({ state, onAction, hl, text }: ViewProps & { text: TextProps }) {
  const head = state.compareBranch ? branchOf(state, state.compareBranch) : null
  const main = branchOf(state, 'main')
  if (!head || !main) return <p className="text-sm">Nothing to compare.</p>
  return (
    <div className="space-y-3">
      <h3 className="text-lg font-semibold">Open a pull request</h3>
      <p className="rounded-md bg-[#F4F2EC] px-3 py-2 text-sm">
        base: <code className="font-mono font-semibold">main</code> ← compare: <code className="font-mono font-semibold">{head.name}</code>
        <span className="ml-2 text-xs text-[#2f6b3a]">✓ Able to merge</span>
      </p>
      <label htmlFor="gh-pr-title" className="text-sm font-semibold">
        Title
      </label>
      <input id="gh-pr-title" {...text('prTitle', G.prTitle)} className={`${input} ${hl(G.prTitle)}`} />
      <label htmlFor="gh-pr-body" className="text-sm font-semibold">
        Description
      </label>
      <textarea id="gh-pr-body" rows={4} {...text('prBody', G.prBody)} placeholder="What changed and why. “Fixes #1” links an issue." className={`${input} ${hl(G.prBody)}`} />
      <div className="flex justify-end">
        <button type="button" data-sherpa-target={G.prCreate} onClick={() => onAction({ type: 'create_pull', target: G.prCreate })} className={`${primary} ${hl(G.prCreate)}`}>
          Create pull request
        </button>
      </div>
      <Diff before={main.files} after={head.files} />
    </div>
  )
}

function Diff({ before, after }: { before: Record<string, string>; after: Record<string, string> }) {
  const changed = Object.keys(after).filter((p) => before[p] !== after[p])
  if (changed.length === 0) return <p className="text-sm text-[#252923]/70">No differences with main.</p>
  return (
    <div className="space-y-2">
      {changed.map((p) => {
        const old = (before[p] ?? '').split('\n')
        const next = after[p].split('\n')
        const removed = old.filter((l) => !next.includes(l))
        const added = next.filter((l) => !old.includes(l))
        return (
          <Box key={p}>
            <p className="border-b border-[#252923]/10 bg-[#F4F2EC] px-3 py-1.5 font-mono text-xs font-semibold">
              {p} <span className="font-normal text-[#2f6b3a]">+{added.length}</span> <span className="font-normal text-[#a0341f]">−{removed.length}</span>
            </p>
            <pre className="overflow-x-auto font-mono text-xs leading-relaxed">
              {removed.map((l, i) => (
                <div key={`r${i}`} className="bg-[#fbe4df] px-3 text-[#7a2a1c]">
                  − {l}
                </div>
              ))}
              {added.map((l, i) => (
                <div key={`a${i}`} className="bg-[#e2f0dc] px-3 text-[#24521f]">
                  + {l}
                </div>
              ))}
            </pre>
          </Box>
        )
      })}
    </div>
  )
}

function PullPage({ state, onAction, hl, text }: ViewProps & { text: TextProps }) {
  const pull = pullOf(state, state.openPull)
  const main = branchOf(state, 'main')
  if (!pull || !main) return <p className="text-sm">Pull request not found.</p>
  const head = branchOf(state, pull.head)
  const run = [...state.runs].reverse().find((r) => r.branch === pull.head)
  const prTab = (tab: 'conversation' | 'checks' | 'files', id: string, label: string) => (
    <button
      type="button"
      data-sherpa-target={id}
      aria-current={state.prTab === tab ? 'page' : undefined}
      onClick={() => onAction({ type: 'pr_tab', target: id, tab })}
      className={`-mb-px cursor-pointer border-b-2 px-3 py-1.5 text-sm ${state.prTab === tab ? 'border-[#c2603a] font-semibold' : 'border-transparent text-[#252923]/75'} ${hl(id)}`}
    >
      {label}
    </button>
  )
  return (
    <div className="space-y-3">
      <h3 className="text-lg font-semibold">
        {pull.title} <span className="font-normal text-[#252923]/75">#{pull.number}</span>
      </h3>
      <p className="flex flex-wrap items-center gap-2 text-sm">
        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold text-white ${pull.status === 'open' ? 'bg-[#2f6b3a]' : 'bg-[#6b3fa0]'}`}>{pull.status === 'open' ? 'Open' : 'Merged'}</span>
        <span className="text-[#252923]/75">
          {pull.head === 'update-docs' ? 'maya-dev wants' : 'You want'} to merge <code className="font-mono">{pull.head}</code> into{' '}
          <code className="font-mono">{pull.base}</code>
        </span>
      </p>
      <nav aria-label="Pull request" className="flex border-b border-[#252923]/15">
        {prTab('conversation', G.prTabConversation, 'Conversation')}
        {prTab('checks', G.prTabChecks, 'Checks')}
        {prTab('files', G.prTabFiles, 'Files changed')}
      </nav>

      {state.prTab === 'files' &&
        (pull.status === 'merged' || !head ? (
          <p className="text-sm text-[#252923]/70">These changes are now part of main.</p>
        ) : (
          <Diff before={main.files} after={head.files} />
        ))}

      {state.prTab === 'checks' && (
        <Box className="p-3 text-sm">
          {run ? (
            <>
              <p className="font-semibold text-[#2f6b3a]">✓ CI / test — passed</p>
              <pre className="mt-2 rounded bg-[#252923] p-2 font-mono text-[11px] leading-relaxed text-[#F4F2EC]">
                {`Run actions/checkout@v4\nRun node src/app.js\nHello from Sherpa!\nJob succeeded (simulated run)`}
              </pre>
              <p className="mt-2 text-xs text-[#252923]/70">Defined in .github/workflows/ci.yml. Runs on every push and pull request.</p>
            </>
          ) : (
            <p>No checks have run for this branch.</p>
          )}
        </Box>
      )}

      {state.prTab === 'conversation' && (
        <div className="space-y-3">
          <Box className="p-3 text-sm">{pull.body || <em className="text-[#252923]/70">No description provided.</em>}</Box>
          {pull.closes.length > 0 && <p className="text-xs text-[#252923]/75">Merging will close issue #{pull.closes.join(', #')}.</p>}
          {pull.comments.map((c, i) => (
            <Box key={i} className="p-3 text-sm">
              <strong>You</strong> commented: {c}
            </Box>
          ))}
          {pull.status === 'open' ? (
            <>
              <Box className="space-y-2 p-3">
                <p className="text-sm font-semibold text-[#2f6b3a]">{run ? '✓ All checks have passed' : 'No checks yet'}</p>
                <p className="text-xs text-[#252923]/70">This branch has no conflicts with the base branch.</p>
                {state.mergeConfirming ? (
                  <button type="button" data-sherpa-target={G.prMergeConfirm} onClick={() => onAction({ type: 'confirm_merge', target: G.prMergeConfirm })} className={`${primary} ${hl(G.prMergeConfirm)}`}>
                    Confirm merge
                  </button>
                ) : (
                  <button type="button" data-sherpa-target={G.prMerge} onClick={() => onAction({ type: 'merge_pull', target: G.prMerge })} className={`${primary} ${hl(G.prMerge)}`}>
                    Merge pull request
                  </button>
                )}
              </Box>
              <label htmlFor="gh-pr-comment" className="text-xs font-semibold">
                Add a comment
              </label>
              <textarea id="gh-pr-comment" rows={2} {...text('prComment', G.prComment)} placeholder="Explain your change or reply to a reviewer" className={`${input} ${hl(G.prComment)}`} />
              <div className="flex justify-end">
                <button type="button" data-sherpa-target={G.prCommentSubmit} onClick={() => onAction({ type: 'comment_pull', target: G.prCommentSubmit })} className={`${btn} ${hl(G.prCommentSubmit)}`}>
                  Comment
                </button>
              </div>
            </>
          ) : (
            <Box className="flex flex-wrap items-center justify-between gap-2 p-3 text-sm">
              <span>
                Pull request merged.{' '}
                {pull.branchDeleted ? (
                  <span className="text-[#252923]/75">Branch {pull.head} was deleted.</span>
                ) : (
                  <span className="text-[#252923]/75">The {pull.head} branch can be safely deleted.</span>
                )}
              </span>
              {!pull.branchDeleted && (
                <button type="button" data-sherpa-target={G.prDeleteBranch} onClick={() => onAction({ type: 'delete_branch', target: G.prDeleteBranch })} className={`${btn} ${hl(G.prDeleteBranch)}`}>
                  Delete branch
                </button>
              )}
            </Box>
          )}
        </div>
      )}
    </div>
  )
}

function ActionsView({ state, onAction, hl }: ViewProps) {
  const open = state.runs.find((r) => r.id === state.runOpen)
  const latest = state.runs.at(-1)
  return (
    <div className="grid gap-4 lg:grid-cols-[1fr_1fr]">
      <Box>
        <p className="border-b border-[#252923]/10 bg-[#F4F2EC] px-3 py-2 text-xs font-semibold">All workflows · CI</p>
        <ul>
          {[...state.runs].reverse().map((r) => (
            <li key={r.id} className="border-b border-[#252923]/10 last:border-0">
              <button
                type="button"
                data-sherpa-target={G.actionsRun}
                onClick={() => onAction({ type: 'open_run', target: G.actionsRun, id: r.id })}
                className={`flex w-full cursor-pointer items-center gap-2 px-3 py-2 text-left text-sm hover:bg-[#F4F2EC] ${r.id === latest?.id ? hl(G.actionsRun) : ''}`}
              >
                <span className="text-[#2f6b3a]">✓</span>
                <span className="font-medium">{r.title}</span>
                <span className="ml-auto text-xs text-[#252923]/70">
                  CI #{r.id} · {r.branch}
                </span>
              </button>
            </li>
          ))}
        </ul>
      </Box>
      <Box className="p-3 text-sm">
        {open ? (
          <>
            <p className="font-semibold">
              CI #{open.id}: {open.title}
            </p>
            <p className="text-xs text-[#252923]/70">
              Triggered by a push to {open.branch} · commit {open.commit}
            </p>
            <pre className="mt-2 rounded bg-[#252923] p-2 font-mono text-[11px] leading-relaxed text-[#F4F2EC]">
              {`✓ Set up job\n✓ Run actions/checkout@v4\n✓ Run node src/app.js\n  Hello from Sherpa!\n✓ Complete job (simulated)`}
            </pre>
            <p className="mt-2 text-xs text-[#252923]/70">Each step comes from .github/workflows/ci.yml.</p>
          </>
        ) : (
          <p className="text-[#252923]/70">Select a run to read its log. Actions runs the workflow automatically on every push.</p>
        )}
      </Box>
    </div>
  )
}

function ReleasesView({ state, onAction, hl, text }: ViewProps & { text: TextProps }) {
  if (state.view === 'release-new') {
    return (
      <div className="max-w-xl space-y-2">
        <h3 className="text-lg font-semibold">Draft a new release</h3>
        <label htmlFor="gh-rel-tag" className="text-sm font-semibold">
          Tag
        </label>
        <input id="gh-rel-tag" {...text('releaseTag', G.releaseTag)} placeholder="v1.0.0" className={`${input} font-mono ${hl(G.releaseTag)}`} />
        <p className="text-[11px] text-[#252923]/70">A tag marks one exact commit on main. Version numbers go MAJOR.MINOR.PATCH.</p>
        <label htmlFor="gh-rel-title" className="text-sm font-semibold">
          Release title
        </label>
        <input id="gh-rel-title" {...text('releaseTitle', G.releaseTitle)} className={`${input} ${hl(G.releaseTitle)}`} />
        <label htmlFor="gh-rel-notes" className="text-sm font-semibold">
          Notes
        </label>
        <textarea id="gh-rel-notes" rows={3} {...text('releaseNotes', G.releaseNotes)} placeholder="What’s new for people using this project" className={`${input} ${hl(G.releaseNotes)}`} />
        <div className="flex justify-end">
          <button type="button" data-sherpa-target={G.releasePublish} onClick={() => onAction({ type: 'publish_release', target: G.releasePublish })} className={`${primary} ${hl(G.releasePublish)}`}>
            Publish release
          </button>
        </div>
      </div>
    )
  }
  return (
    <div className="space-y-3">
      <div className="flex justify-end">
        <button type="button" data-sherpa-target={G.releasesNew} onClick={() => onAction({ type: 'new_release', target: G.releasesNew })} className={`${primary} ${hl(G.releasesNew)}`}>
          Draft a new release
        </button>
      </div>
      {state.releases.length === 0 ? (
        <Box className="p-6 text-center text-sm text-[#252923]/70">No releases yet. A release packages a tagged version for people to download.</Box>
      ) : (
        [...state.releases].reverse().map((r) => (
          <Box key={r.tag} className="p-3">
            <p className="font-semibold">
              {r.title} <span className="ml-1 rounded-full bg-[#CEDCC5] px-2 py-0.5 font-mono text-[11px]">{r.tag}</span>
              <span className="ml-1 rounded-full border border-[#2f6b3a] px-2 py-0.5 text-[11px] text-[#2f6b3a]">Latest</span>
            </p>
            {r.notes && <p className="mt-1 text-sm">{r.notes}</p>}
          </Box>
        ))
      )}
    </div>
  )
}
