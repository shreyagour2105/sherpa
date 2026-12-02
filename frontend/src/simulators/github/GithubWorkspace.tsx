import { GITHUB_TARGET_IDS, type GithubAction, type GithubState } from '@sherpa/shared'
import {
  Check,
  Code2,
  Eye,
  FileCode2,
  FileText,
  GitBranch,
  GitCommitHorizontal,
  GitMerge,
  GitPullRequest,
  MessageSquare,
  Pencil,
  Plus,
  RotateCcw,
  Trash2,
} from 'lucide-react'
import { useState } from 'react'

interface GithubWorkspaceProps {
  state: GithubState
  onAction: (action: GithubAction) => void
  onResetAll?: () => void
  highlightedTarget?: string | null
  devMode?: boolean
}

function renderMarkdownPreview(markdown: string) {
  const lines = markdown.split('\n')
  const elements: React.ReactNode[] = []
  let inCodeBlock = false
  let codeLines: string[] = []

  lines.forEach((line, idx) => {
    if (line.startsWith('```')) {
      if (inCodeBlock) {
        elements.push(
          <pre
            key={`code-${idx}`}
            className="my-2 p-3 rounded bg-[#252923] text-[#f4f2ec] text-xs font-mono overflow-x-auto"
          >
            {codeLines.join('\n')}
          </pre>,
        )
        codeLines = []
        inCodeBlock = false
      } else {
        inCodeBlock = true
      }
      return
    }
    if (inCodeBlock) {
      codeLines.push(line)
      return
    }
    if (line.startsWith('# ')) {
      elements.push(
        <h1 key={idx} className="text-lg font-bold text-[#252923] border-b border-black/10 pb-1.5 mb-2">
          {line.slice(2)}
        </h1>,
      )
    } else if (line.startsWith('## ')) {
      elements.push(
        <h2 key={idx} className="text-sm font-semibold text-[#252923] mt-3 mb-1.5">
          {line.slice(3)}
        </h2>,
      )
    } else if (line.startsWith('### ')) {
      elements.push(
        <h3 key={idx} className="text-xs font-semibold text-[#252923] mt-2 mb-1">
          {line.slice(4)}
        </h3>,
      )
    } else if (line.startsWith('- ') || /^\d+\.\s/.test(line)) {
      elements.push(
        <li key={idx} className="ml-4 text-xs text-[#252923]/90 leading-relaxed list-disc">
          {line.replace(/^(-\s|\d+\.\s)/, '')}
        </li>,
      )
    } else if (line.trim() === '') {
      elements.push(<div key={idx} className="h-2" />)
    } else {
      elements.push(
        <p key={idx} className="text-xs text-[#252923]/90 leading-relaxed">
          {line}
        </p>,
      )
    }
  })

  return <div className="p-4 bg-white rounded-b-md">{elements}</div>
}

function renderDiffLines(beforeContent: string, afterContent: string) {
  const beforeLines = beforeContent.split('\n')
  const afterLines = afterContent.split('\n')
  const beforeSet = new Set(beforeLines)
  const afterSet = new Set(afterLines)

  const rows: { kind: 'same' | 'del' | 'add'; text: string }[] = []
  for (const line of beforeLines) {
    if (!afterSet.has(line)) {
      rows.push({ kind: 'del', text: line })
    } else {
      rows.push({ kind: 'same', text: line })
    }
  }
  for (const line of afterLines) {
    if (!beforeSet.has(line)) {
      rows.push({ kind: 'add', text: line })
    }
  }

  return (
    <div className="font-mono text-xs border border-black/10 rounded overflow-hidden bg-white">
      {rows.map((row, idx) => (
        <div
          key={idx}
          className={
            row.kind === 'add'
              ? 'px-3 py-0.5 bg-[#cedcc5]/45 text-[#252923]'
              : row.kind === 'del'
                ? 'px-3 py-0.5 bg-red-100/70 text-red-900'
                : 'px-3 py-0.5 text-[#252923]/75'
          }
        >
          <span className="inline-block w-4 select-none opacity-60">
            {row.kind === 'add' ? '+' : row.kind === 'del' ? '-' : ' '}
          </span>
          {row.text || ' '}
        </div>
      ))}
    </div>
  )
}

export function GithubWorkspace({
  state,
  onAction,
  onResetAll,
  highlightedTarget,
  devMode = false,
}: GithubWorkspaceProps) {
  const [newBranchName, setNewBranchName] = useState('')
  const [commitMessage, setCommitMessage] = useState('')

  const [issueTitle, setIssueTitle] = useState('')
  const [issueBody, setIssueBody] = useState('')
  const [issueLabels, setIssueLabels] = useState<string[]>([])

  const [creatingPr, setCreatingPr] = useState(false)
  const [prBase, setPrBase] = useState('main')
  const [prCompare, setPrCompare] = useState(() => {
    const other = Object.keys(state.branches).find((b) => b !== 'main')
    return other ?? 'main'
  })
  const [prTitle, setPrTitle] = useState('')
  const [prBody, setPrBody] = useState('')
  const [prComment, setPrComment] = useState('')

  const ringClass = (targetId: string) =>
    highlightedTarget === targetId ? 'ring-2 ring-[#56764b] ring-offset-1' : ''

  const branchNames = Object.keys(state.branches)
  const branchFiles = state.branches[state.currentBranch] ?? {}
  const committedContent = branchFiles[state.currentFile] ?? ''
  const hasUnsavedChanges = state.draftContent !== committedContent
  const isMarkdown = state.currentFile.endsWith('.md')

  const branchCommits = state.commits.filter((c) => c.branch === state.currentBranch)
  const openIssuesCount = state.issues.filter((i) => i.status === 'open').length
  const openPrCount = state.pullRequests.filter((pr) => pr.status === 'open').length
  const selectedPr =
    state.pullRequests.find((pr) => pr.number === state.selectedPrNumber) ?? state.pullRequests[0] ?? null

  const toggleIssueLabel = (label: string) => {
    setIssueLabels((prev) => (prev.includes(label) ? prev.filter((item) => item !== label) : [...prev, label]))
  }

  const handleCreateBranch = () => {
    const trimmed = newBranchName.trim()
    if (!trimmed) return
    onAction({ type: 'create_branch', target: GITHUB_TARGET_IDS.branchCreate, name: trimmed })
    setNewBranchName('')
  }

  const handleCommit = () => {
    const trimmed = commitMessage.trim()
    if (!trimmed) return
    onAction({ type: 'commit_changes', target: GITHUB_TARGET_IDS.commitSubmit, message: trimmed })
    setCommitMessage('')
  }

  const handleCreateIssue = () => {
    const trimmed = issueTitle.trim()
    if (!trimmed) return
    onAction({
      type: 'create_issue',
      target: GITHUB_TARGET_IDS.issueSubmit,
      title: trimmed,
      body: issueBody,
      labels: issueLabels,
    })
    setIssueTitle('')
    setIssueBody('')
    setIssueLabels([])
  }

  const handleOpenPr = () => {
    const trimmed = prTitle.trim()
    if (!trimmed) return
    onAction({
      type: 'open_pr',
      target: GITHUB_TARGET_IDS.prSubmit,
      base: prBase,
      compare: prCompare,
      title: trimmed,
      body: prBody,
    })
    setCreatingPr(false)
    setPrTitle('')
    setPrBody('')
  }

  const handleAddPrComment = () => {
    const trimmed = prComment.trim()
    if (!trimmed || !selectedPr) return
    onAction({
      type: 'comment_pr',
      target: GITHUB_TARGET_IDS.prCommentSubmit,
      prNumber: selectedPr.number,
      comment: trimmed,
    })
    setPrComment('')
  }

  return (
    <section
      aria-label="GitHub Practice Simulator"
      className="flex flex-col flex-1 min-h-0 bg-[#f4f2ec] border border-black/10 rounded-lg overflow-hidden text-[#252923]"
    >
      {/* Top Simulated Repo Banner */}
      <header className="px-4 py-2.5 bg-white border-b border-black/10 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center px-2 py-0.5 rounded text-[11px] font-medium bg-[#cedcc5]/60 text-[#252923] border border-[#56764b]/30">
            Simulated practice repo
          </span>
          <span className="text-sm font-semibold tracking-tight text-[#252923]">
            sherpa-demo / plant-waterer
          </span>
        </div>
        {onResetAll && (
          <button
            type="button"
            onClick={onResetAll}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded border border-black/15 bg-white hover:bg-[#f4f2ec] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reset repo</span>
          </button>
        )}
      </header>

      {/* Repo Tabs */}
      <nav className="px-4 pt-2 bg-white border-b border-black/10 flex items-center gap-1">
        <button
          type="button"
          data-sherpa-target={GITHUB_TARGET_IDS.tabCode}
          onClick={() => onAction({ type: 'switch_tab', target: GITHUB_TARGET_IDS.tabCode, tab: 'code' })}
          className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border-b-2 transition-colors cursor-pointer ${
            state.activeTab === 'code'
              ? 'border-[#56764b] text-[#252923]'
              : 'border-transparent text-[#252923]/70 hover:text-[#252923]'
          } ${ringClass(GITHUB_TARGET_IDS.tabCode)}`}
        >
          <Code2 className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Code</span>
        </button>

        <button
          type="button"
          data-sherpa-target={GITHUB_TARGET_IDS.tabIssues}
          onClick={() => onAction({ type: 'switch_tab', target: GITHUB_TARGET_IDS.tabIssues, tab: 'issues' })}
          className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border-b-2 transition-colors cursor-pointer ${
            state.activeTab === 'issues'
              ? 'border-[#56764b] text-[#252923]'
              : 'border-transparent text-[#252923]/70 hover:text-[#252923]'
          } ${ringClass(GITHUB_TARGET_IDS.tabIssues)}`}
        >
          <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Issues</span>
          <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-[#f4f2ec] border border-black/10">
            {openIssuesCount}
          </span>
        </button>

        <button
          type="button"
          data-sherpa-target={GITHUB_TARGET_IDS.tabPulls}
          onClick={() => onAction({ type: 'switch_tab', target: GITHUB_TARGET_IDS.tabPulls, tab: 'pulls' })}
          className={`inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium border-b-2 transition-colors cursor-pointer ${
            state.activeTab === 'pulls'
              ? 'border-[#56764b] text-[#252923]'
              : 'border-transparent text-[#252923]/70 hover:text-[#252923]'
          } ${ringClass(GITHUB_TARGET_IDS.tabPulls)}`}
        >
          <GitPullRequest className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Pull requests</span>
          <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-[#f4f2ec] border border-black/10">
            {openPrCount}
          </span>
        </button>
      </nav>

      {/* Main Workspace Body */}
      <div className="flex-1 min-h-0 overflow-y-auto p-4">
        {state.activeTab === 'code' && (
          <div className="flex flex-col gap-3">
            {/* Branch Controls */}
            <div className="flex flex-wrap items-center justify-between gap-2 bg-white p-2.5 rounded-md border border-black/10">
              <div className="flex items-center gap-2">
                <GitBranch className="w-4 h-4 text-[#56764b]" aria-hidden="true" />
                <select
                  aria-label="Current branch"
                  data-sherpa-target={GITHUB_TARGET_IDS.branchSelector}
                  value={state.currentBranch}
                  onChange={(e) =>
                    onAction({ type: 'switch_branch', target: GITHUB_TARGET_IDS.branchSelector, name: e.target.value })
                  }
                  className={`px-2.5 py-1 text-xs font-medium rounded border border-black/15 bg-[#f4f2ec] cursor-pointer ${ringClass(
                    GITHUB_TARGET_IDS.branchSelector,
                  )}`}
                >
                  {branchNames.map((branch) => (
                    <option key={branch} value={branch}>
                      {branch}
                    </option>
                  ))}
                </select>
                <span className="text-[11px] text-[#252923]/75">
                  {branchNames.length} {branchNames.length === 1 ? 'branch' : 'branches'}
                </span>
              </div>

              <div className="flex items-center gap-1.5">
                <input
                  type="text"
                  aria-label="New branch name"
                  placeholder="New branch name..."
                  data-sherpa-target={GITHUB_TARGET_IDS.branchInput}
                  value={newBranchName}
                  onChange={(e) => setNewBranchName(e.target.value)}
                  className={`px-2.5 py-1 text-xs rounded border border-black/15 bg-white w-44 ${ringClass(
                    GITHUB_TARGET_IDS.branchInput,
                  )}`}
                />
                <button
                  type="button"
                  data-sherpa-target={GITHUB_TARGET_IDS.branchCreate}
                  onClick={handleCreateBranch}
                  disabled={!newBranchName.trim()}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded bg-[#56764b] text-white hover:bg-[#49653f] disabled:opacity-40 cursor-pointer ${ringClass(
                    GITHUB_TARGET_IDS.branchCreate,
                  )}`}
                >
                  <Plus className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Create branch</span>
                </button>
              </div>
            </div>

            {/* File Tree + Viewer/Editor */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
              {/* File Tree */}
              <aside
                data-sherpa-target={GITHUB_TARGET_IDS.repoExplorer}
                className={`lg:col-span-4 bg-white rounded-md border border-black/10 p-2.5 flex flex-col gap-1 self-start ${ringClass(
                  GITHUB_TARGET_IDS.repoExplorer,
                )}`}
              >
                <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#252923]/75">
                  Repository files
                </div>
                <button
                  type="button"
                  data-sherpa-target={GITHUB_TARGET_IDS.fileTreeReadme}
                  onClick={() =>
                    onAction({ type: 'open_file', target: GITHUB_TARGET_IDS.fileTreeReadme, path: 'README.md' })
                  }
                  className={`flex items-center gap-2 px-2.5 py-1.5 rounded text-xs font-medium text-left cursor-pointer ${
                    state.currentFile === 'README.md'
                      ? 'bg-[#cedcc5]/55 text-[#252923]'
                      : 'hover:bg-[#f4f2ec] text-[#252923]/80'
                  } ${ringClass(GITHUB_TARGET_IDS.fileTreeReadme)}`}
                >
                  <FileText className="w-3.5 h-3.5 text-[#56764b]" aria-hidden="true" />
                  <span>README.md</span>
                </button>

                <button
                  type="button"
                  data-sherpa-target={GITHUB_TARGET_IDS.fileTreeGuide}
                  onClick={() =>
                    onAction({ type: 'open_file', target: GITHUB_TARGET_IDS.fileTreeGuide, path: 'CONTRIBUTING.md' })
                  }
                  className={`flex items-center gap-2 px-2.5 py-1.5 rounded text-xs font-medium text-left cursor-pointer ${
                    state.currentFile === 'CONTRIBUTING.md'
                      ? 'bg-[#cedcc5]/55 text-[#252923]'
                      : 'hover:bg-[#f4f2ec] text-[#252923]/80'
                  } ${ringClass(GITHUB_TARGET_IDS.fileTreeGuide)}`}
                >
                  <FileText className="w-3.5 h-3.5 text-[#56764b]" aria-hidden="true" />
                  <span>CONTRIBUTING.md</span>
                </button>

                <button
                  type="button"
                  data-sherpa-target={GITHUB_TARGET_IDS.fileTreeSrc}
                  onClick={() =>
                    onAction({ type: 'open_file', target: GITHUB_TARGET_IDS.fileTreeSrc, path: 'src/index.ts' })
                  }
                  className={`flex items-center gap-2 px-2.5 py-1.5 rounded text-xs font-medium text-left cursor-pointer ${
                    state.currentFile === 'src/index.ts'
                      ? 'bg-[#cedcc5]/55 text-[#252923]'
                      : 'hover:bg-[#f4f2ec] text-[#252923]/80'
                  } ${ringClass(GITHUB_TARGET_IDS.fileTreeSrc)}`}
                >
                  <FileCode2 className="w-3.5 h-3.5 text-[#56764b]" aria-hidden="true" />
                  <span>src/index.ts</span>
                </button>

                {/* Branch Commit History */}
                <div className="mt-3 pt-2.5 border-t border-black/10">
                  <div className="px-2 py-1 text-[11px] font-semibold uppercase tracking-wider text-[#252923]/75">
                    Commits on {state.currentBranch} ({branchCommits.length})
                  </div>
                  <ul className="flex flex-col gap-1 mt-1">
                    {branchCommits.slice(-4).reverse().map((commit) => (
                      <li key={commit.id} className="px-2 py-1 rounded bg-[#f4f2ec]/70 text-[11px]">
                        <div className="flex items-center gap-1 font-medium text-[#252923] truncate">
                          <GitCommitHorizontal className="w-3 h-3 shrink-0 text-[#56764b]" aria-hidden="true" />
                          <span className="truncate">{commit.message}</span>
                        </div>
                        <div className="text-[10px] font-mono text-[#252923]/75 pl-4">{commit.id}</div>
                      </li>
                    ))}
                  </ul>
                </div>
              </aside>

              {/* File Viewer / Editor */}
              <div className="lg:col-span-8 flex flex-col gap-3">
                <div className="bg-white rounded-md border border-black/10 overflow-hidden">
                  <div className="px-3 py-2 bg-[#f4f2ec]/70 border-b border-black/10 flex items-center justify-between gap-2">
                    <span className="text-xs font-mono font-semibold text-[#252923]">{state.currentFile}</span>
                    <div className="flex items-center gap-1.5">
                      {isMarkdown && (
                        <button
                          type="button"
                          data-sherpa-target={GITHUB_TARGET_IDS.editorPreviewTab}
                          onClick={() =>
                            onAction({
                              type: 'preview_markdown',
                              target: GITHUB_TARGET_IDS.editorPreviewTab,
                              open: !state.previewOpen,
                            })
                          }
                          className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded border transition-colors cursor-pointer ${
                            state.previewOpen
                              ? 'bg-[#56764b] text-white border-[#56764b]'
                              : 'bg-white text-[#252923] border-black/15 hover:bg-[#f4f2ec]'
                          } ${ringClass(GITHUB_TARGET_IDS.editorPreviewTab)}`}
                        >
                          <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>{state.previewOpen ? 'Raw' : 'Preview'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        data-sherpa-target={GITHUB_TARGET_IDS.editorToggle}
                        onClick={() =>
                          onAction({
                            type: 'edit_file',
                            target: GITHUB_TARGET_IDS.editorToggle,
                            content: state.draftContent,
                          })
                        }
                        className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded border transition-colors cursor-pointer ${
                          state.editing && !state.previewOpen
                            ? 'bg-[#56764b] text-white border-[#56764b]'
                            : 'bg-white text-[#252923] border-black/15 hover:bg-[#f4f2ec]'
                        } ${ringClass(GITHUB_TARGET_IDS.editorToggle)}`}
                      >
                        <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Edit file</span>
                      </button>
                    </div>
                  </div>

                  {state.previewOpen && isMarkdown ? (
                    renderMarkdownPreview(state.draftContent)
                  ) : state.editing ? (
                    <div className="p-3">
                      <textarea
                        aria-label="File editor"
                        data-sherpa-target={GITHUB_TARGET_IDS.editorTextarea}
                        value={state.draftContent}
                        onChange={(e) =>
                          onAction({
                            type: 'edit_file',
                            target: GITHUB_TARGET_IDS.editorTextarea,
                            content: e.target.value,
                          })
                        }
                        rows={12}
                        className={`w-full p-2.5 text-xs font-mono rounded border border-black/15 bg-[#f4f2ec]/40 focus:outline-none ${ringClass(
                          GITHUB_TARGET_IDS.editorTextarea,
                        )}`}
                      />
                    </div>
                  ) : (
                    <pre className="p-3 text-xs font-mono text-[#252923]/90 overflow-x-auto leading-relaxed whitespace-pre-wrap">
                      {state.draftContent}
                    </pre>
                  )}
                </div>

                {/* Commit Changes Box */}
                <div className="bg-white rounded-md border border-black/10 p-3 flex flex-col gap-2">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-[#252923]">Commit changes to {state.currentBranch}</span>
                    {hasUnsavedChanges && (
                      <span className="text-[11px] font-medium text-[#56764b]">Uncommitted edits ready</span>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      aria-label="Commit message"
                      placeholder="Describe your change (e.g. docs: add setup steps)"
                      data-sherpa-target={GITHUB_TARGET_IDS.commitMessage}
                      value={commitMessage}
                      onChange={(e) => setCommitMessage(e.target.value)}
                      className={`flex-1 min-w-[200px] px-2.5 py-1.5 text-xs rounded border border-black/15 bg-white ${ringClass(
                        GITHUB_TARGET_IDS.commitMessage,
                      )}`}
                    />
                    <button
                      type="button"
                      data-sherpa-target={GITHUB_TARGET_IDS.commitSubmit}
                      onClick={handleCommit}
                      disabled={!commitMessage.trim()}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded bg-[#56764b] text-white hover:bg-[#49653f] disabled:opacity-40 cursor-pointer ${ringClass(
                        GITHUB_TARGET_IDS.commitSubmit,
                      )}`}
                    >
                      <GitCommitHorizontal className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Commit changes</span>
                    </button>
                  </div>
                </div>
              </div>
            </div>
          </div>
        )}

        {state.activeTab === 'issues' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-3">
            {/* New Issue Form */}
            <div className="lg:col-span-5 bg-white rounded-md border border-black/10 p-3.5 flex flex-col gap-2.5 self-start">
              <h2 className="text-sm font-semibold text-[#252923]">Open a new issue</h2>
              <input
                type="text"
                aria-label="Issue title"
                placeholder="Issue title"
                data-sherpa-target={GITHUB_TARGET_IDS.issueTitle}
                value={issueTitle}
                onChange={(e) => setIssueTitle(e.target.value)}
                className={`px-2.5 py-1.5 text-xs rounded border border-black/15 bg-white ${ringClass(
                  GITHUB_TARGET_IDS.issueTitle,
                )}`}
              />
              <textarea
                aria-label="Issue description"
                placeholder="Describe the bug or documentation improvement..."
                data-sherpa-target={GITHUB_TARGET_IDS.issueBody}
                value={issueBody}
                onChange={(e) => setIssueBody(e.target.value)}
                rows={4}
                className={`px-2.5 py-1.5 text-xs rounded border border-black/15 bg-white ${ringClass(
                  GITHUB_TARGET_IDS.issueBody,
                )}`}
              />
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-medium text-[#252923]/70 mr-1">Labels:</span>
                <button
                  type="button"
                  data-sherpa-target={GITHUB_TARGET_IDS.issueLabelBug}
                  onClick={() => toggleIssueLabel('bug')}
                  className={`px-2.5 py-0.5 text-xs font-medium rounded-full border cursor-pointer ${
                    issueLabels.includes('bug')
                      ? 'bg-red-700 text-white border-red-700'
                      : 'bg-red-50 text-red-800 border-red-200 hover:bg-red-100'
                  } ${ringClass(GITHUB_TARGET_IDS.issueLabelBug)}`}
                >
                  bug
                </button>
                <button
                  type="button"
                  data-sherpa-target={GITHUB_TARGET_IDS.issueLabelDocs}
                  onClick={() => toggleIssueLabel('documentation')}
                  className={`px-2.5 py-0.5 text-xs font-medium rounded-full border cursor-pointer ${
                    issueLabels.includes('documentation')
                      ? 'bg-[#56764b] text-white border-[#56764b]'
                      : 'bg-[#cedcc5]/45 text-[#252923] border-[#56764b]/30 hover:bg-[#cedcc5]'
                  } ${ringClass(GITHUB_TARGET_IDS.issueLabelDocs)}`}
                >
                  documentation
                </button>
              </div>
              <button
                type="button"
                data-sherpa-target={GITHUB_TARGET_IDS.issueSubmit}
                onClick={handleCreateIssue}
                disabled={!issueTitle.trim()}
                className={`inline-flex items-center justify-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded bg-[#56764b] text-white hover:bg-[#49653f] disabled:opacity-40 cursor-pointer ${ringClass(
                  GITHUB_TARGET_IDS.issueSubmit,
                )}`}
              >
                <span>Submit new issue</span>
              </button>
            </div>

            {/* Issues List */}
            <div className="lg:col-span-7 bg-white rounded-md border border-black/10 p-3.5 flex flex-col gap-2">
              <div className="text-xs font-semibold text-[#252923]">
                Issues ({state.issues.length})
              </div>
              {state.issues.length === 0 ? (
                <p className="text-xs text-[#252923]/75 py-6 text-center">
                  No issues yet. Create one using the form to track bugs or doc tasks.
                </p>
              ) : (
                <ul className="flex flex-col gap-2">
                  {state.issues.map((issue) => (
                    <li key={issue.number} className="p-3 rounded border border-black/10 bg-[#f4f2ec]/50">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="text-xs font-mono text-[#252923]/75">#{issue.number}</span>
                        <span className="text-xs font-semibold text-[#252923]">{issue.title}</span>
                        {issue.labels.map((label) => (
                          <span
                            key={label}
                            className={`px-2 py-0.5 text-[10px] font-medium rounded-full ${
                              label === 'bug'
                                ? 'bg-red-100 text-red-800'
                                : 'bg-[#cedcc5]/70 text-[#252923]'
                            }`}
                          >
                            {label}
                          </span>
                        ))}
                      </div>
                      {issue.body && <p className="text-xs text-[#252923]/80 mt-1">{issue.body}</p>}
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>
        )}

        {state.activeTab === 'pulls' && (
          <div className="flex flex-col gap-3">
            {/* PR Toolbar */}
            <div className="flex flex-wrap items-center justify-between gap-2 bg-white p-2.5 rounded-md border border-black/10">
              <div className="flex flex-wrap items-center gap-1.5">
                {state.pullRequests.map((pr) => (
                  <button
                    key={pr.number}
                    type="button"
                    onClick={() => {
                      setCreatingPr(false)
                      onAction({ type: 'view_diff', target: GITHUB_TARGET_IDS.prFilesTab, prNumber: pr.number })
                    }}
                    className={`px-2.5 py-1 text-xs font-medium rounded border cursor-pointer ${
                      !creatingPr && selectedPr?.number === pr.number
                        ? 'bg-[#cedcc5]/60 border-[#56764b] text-[#252923]'
                        : 'bg-[#f4f2ec] border-black/10 text-[#252923]/80'
                    }`}
                  >
                    #{pr.number} {pr.title}
                  </button>
                ))}
              </div>
              <button
                type="button"
                data-sherpa-target={GITHUB_TARGET_IDS.prNew}
                onClick={() => {
                  const other = branchNames.find((b) => b !== 'main') ?? 'main'
                  setPrCompare(other)
                  setCreatingPr(true)
                }}
                className={`inline-flex items-center gap-1.5 px-3 py-1 text-xs font-medium rounded bg-[#56764b] text-white hover:bg-[#49653f] cursor-pointer ${ringClass(
                  GITHUB_TARGET_IDS.prNew,
                )}`}
              >
                <GitPullRequest className="w-3.5 h-3.5" aria-hidden="true" />
                <span>New pull request</span>
              </button>
            </div>

            {creatingPr ? (
              <div className="bg-white rounded-md border border-black/10 p-4 flex flex-col gap-3">
                <h2 className="text-sm font-semibold text-[#252923]">Compare changes</h2>
                <div className="flex flex-wrap items-center gap-2">
                  <label className="text-xs font-medium flex items-center gap-1.5">
                    <span>Base:</span>
                    <select
                      aria-label="Base branch"
                      data-sherpa-target={GITHUB_TARGET_IDS.prBase}
                      value={prBase}
                      onChange={(e) => setPrBase(e.target.value)}
                      className={`px-2 py-1 text-xs rounded border border-black/15 bg-[#f4f2ec] ${ringClass(
                        GITHUB_TARGET_IDS.prBase,
                      )}`}
                    >
                      {branchNames.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>
                  </label>
                  <span className="text-xs text-[#252923]/75">←</span>
                  <label className="text-xs font-medium flex items-center gap-1.5">
                    <span>Compare:</span>
                    <select
                      aria-label="Compare branch"
                      data-sherpa-target={GITHUB_TARGET_IDS.prCompare}
                      value={prCompare}
                      onChange={(e) => setPrCompare(e.target.value)}
                      className={`px-2 py-1 text-xs rounded border border-black/15 bg-[#f4f2ec] ${ringClass(
                        GITHUB_TARGET_IDS.prCompare,
                      )}`}
                    >
                      {branchNames.map((b) => (
                        <option key={b} value={b}>
                          {b}
                        </option>
                      ))}
                    </select>
                  </label>
                </div>

                <input
                  type="text"
                  aria-label="Pull request title"
                  placeholder="Pull request title"
                  data-sherpa-target={GITHUB_TARGET_IDS.prTitle}
                  value={prTitle}
                  onChange={(e) => setPrTitle(e.target.value)}
                  className={`px-2.5 py-1.5 text-xs rounded border border-black/15 bg-white ${ringClass(
                    GITHUB_TARGET_IDS.prTitle,
                  )}`}
                />

                <textarea
                  aria-label="Pull request description"
                  placeholder="Summarize what changed and why..."
                  data-sherpa-target={GITHUB_TARGET_IDS.prBody}
                  value={prBody}
                  onChange={(e) => setPrBody(e.target.value)}
                  rows={3}
                  className={`px-2.5 py-1.5 text-xs rounded border border-black/15 bg-white ${ringClass(
                    GITHUB_TARGET_IDS.prBody,
                  )}`}
                />

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    data-sherpa-target={GITHUB_TARGET_IDS.prSubmit}
                    onClick={handleOpenPr}
                    disabled={!prTitle.trim() || prBase === prCompare}
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded bg-[#56764b] text-white hover:bg-[#49653f] disabled:opacity-40 cursor-pointer ${ringClass(
                      GITHUB_TARGET_IDS.prSubmit,
                    )}`}
                  >
                    <span>Create pull request</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setCreatingPr(false)}
                    className="px-3 py-1.5 text-xs font-medium rounded border border-black/15 bg-white hover:bg-[#f4f2ec] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            ) : selectedPr ? (
              <div className="bg-white rounded-md border border-black/10 p-4 flex flex-col gap-3">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-black/10">
                  <div>
                    <h2 className="text-sm font-semibold text-[#252923]">
                      {selectedPr.title} <span className="font-mono text-[#252923]/75">#{selectedPr.number}</span>
                    </h2>
                    <div className="flex flex-wrap items-center gap-2 mt-1 text-xs">
                      <span
                        className={`px-2 py-0.5 rounded-full text-[11px] font-medium ${
                          selectedPr.status === 'merged'
                            ? 'bg-purple-100 text-purple-900'
                            : 'bg-[#cedcc5]/70 text-[#252923]'
                        }`}
                      >
                        {selectedPr.status === 'merged' ? 'Merged' : 'Open'}
                      </span>
                      <span className="text-[#252923]/75">
                        wants to merge <code className="font-mono bg-[#f4f2ec] px-1 rounded">{selectedPr.compare}</code>{' '}
                        into <code className="font-mono bg-[#f4f2ec] px-1 rounded">{selectedPr.base}</code>
                      </span>
                      {selectedPr.approved && (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-medium bg-[#56764b] text-white">
                          <Check className="w-3 h-3" aria-hidden="true" />
                          Approved
                        </span>
                      )}
                    </div>
                  </div>

                  <button
                    type="button"
                    data-sherpa-target={GITHUB_TARGET_IDS.prFilesTab}
                    onClick={() =>
                      onAction({
                        type: 'view_diff',
                        target: GITHUB_TARGET_IDS.prFilesTab,
                        prNumber: selectedPr.number,
                      })
                    }
                    className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded border cursor-pointer ${
                      state.prDiffViewed
                        ? 'bg-[#cedcc5]/60 border-[#56764b] text-[#252923]'
                        : 'bg-white border-black/15 hover:bg-[#f4f2ec]'
                    } ${ringClass(GITHUB_TARGET_IDS.prFilesTab)}`}
                  >
                    <FileText className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Files changed (1)</span>
                  </button>
                </div>

                {selectedPr.body && <p className="text-xs text-[#252923]/85">{selectedPr.body}</p>}

                {/* Diff Viewer */}
                {state.prDiffViewed && (
                  <div className="flex flex-col gap-1.5">
                    <div className="text-xs font-mono font-semibold text-[#252923]">
                      Diff: {selectedPr.changedFile}
                    </div>
                    {renderDiffLines(selectedPr.beforeContent, selectedPr.afterContent)}
                  </div>
                )}

                {/* Review Comments */}
                <div className="flex flex-col gap-2 pt-2 border-t border-black/10">
                  <div className="text-xs font-semibold text-[#252923]">
                    Review comments ({selectedPr.comments.length})
                  </div>
                  {selectedPr.comments.map((comment, idx) => (
                    <div key={idx} className="p-2.5 rounded bg-[#f4f2ec]/70 border border-black/10 text-xs">
                      {comment}
                    </div>
                  ))}
                  <textarea
                    aria-label="Review comment"
                    placeholder="Leave a constructive review comment..."
                    data-sherpa-target={GITHUB_TARGET_IDS.prCommentInput}
                    value={prComment}
                    onChange={(e) => setPrComment(e.target.value)}
                    rows={2}
                    className={`px-2.5 py-1.5 text-xs rounded border border-black/15 bg-white ${ringClass(
                      GITHUB_TARGET_IDS.prCommentInput,
                    )}`}
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      data-sherpa-target={GITHUB_TARGET_IDS.prCommentSubmit}
                      onClick={handleAddPrComment}
                      disabled={!prComment.trim()}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded border border-black/15 bg-white hover:bg-[#f4f2ec] disabled:opacity-40 cursor-pointer ${ringClass(
                        GITHUB_TARGET_IDS.prCommentSubmit,
                      )}`}
                    >
                      <MessageSquare className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Add review comment</span>
                    </button>

                    <button
                      type="button"
                      data-sherpa-target={GITHUB_TARGET_IDS.prApprove}
                      onClick={() =>
                        onAction({
                          type: 'approve_pr',
                          target: GITHUB_TARGET_IDS.prApprove,
                          prNumber: selectedPr.number,
                        })
                      }
                      disabled={selectedPr.approved}
                      className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded border border-[#56764b] text-[#56764b] bg-white hover:bg-[#cedcc5]/40 disabled:opacity-50 cursor-pointer ${ringClass(
                        GITHUB_TARGET_IDS.prApprove,
                      )}`}
                    >
                      <Check className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>{selectedPr.approved ? 'Approved' : 'Approve'}</span>
                    </button>

                    {selectedPr.status === 'open' ? (
                      <button
                        type="button"
                        data-sherpa-target={GITHUB_TARGET_IDS.prMerge}
                        onClick={() =>
                          onAction({
                            type: 'merge_pr',
                            target: GITHUB_TARGET_IDS.prMerge,
                            prNumber: selectedPr.number,
                          })
                        }
                        className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded bg-[#56764b] text-white hover:bg-[#49653f] cursor-pointer ${ringClass(
                          GITHUB_TARGET_IDS.prMerge,
                        )}`}
                      >
                        <GitMerge className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Merge pull request</span>
                      </button>
                    ) : (
                      selectedPr.compare in state.branches && (
                        <button
                          type="button"
                          data-sherpa-target={GITHUB_TARGET_IDS.prDeleteBranch}
                          onClick={() =>
                            onAction({
                              type: 'delete_branch',
                              target: GITHUB_TARGET_IDS.prDeleteBranch,
                              name: selectedPr.compare,
                            })
                          }
                          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded border border-red-300 bg-red-50 text-red-800 hover:bg-red-100 cursor-pointer ${ringClass(
                            GITHUB_TARGET_IDS.prDeleteBranch,
                          )}`}
                        >
                          <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Delete branch ({selectedPr.compare})</span>
                        </button>
                      )
                    )}
                  </div>
                </div>
              </div>
            ) : null}
          </div>
        )}
      </div>

      {devMode && (
        <footer className="px-3 py-1 border-t border-black/10 bg-white/85 flex items-center justify-between text-[11px] font-mono text-[#252923]/75">
          <span>
            tab={state.activeTab} branch={state.currentBranch} file={state.currentFile} rev={state.revision}
          </span>
          {state.lastAction && (
            <span>
              last={state.lastAction.type} ({state.lastAction.target})
            </span>
          )}
        </footer>
      )}
    </section>
  )
}
