import { GIT_TARGET_IDS, type GitAction, type GitCommitNode, type GitState } from '@sherpa/shared'
import {
  FileCode2,
  FilePlus2,
  GitBranch,
  GitCommitHorizontal,
  Globe,
  RotateCcw,
  Save,
  Terminal,
} from 'lucide-react'
import { useEffect, useMemo, useRef, useState, type KeyboardEvent } from 'react'
import { gitFields, type GitSimState } from './gitReducer'

interface GitWorkspaceProps {
  state: GitState
  onAction: (action: GitAction) => void
  onResetAll?: () => void
  highlightedTarget?: string | null
  devMode?: boolean
}

function highlightClass(highlightedTarget: string | null | undefined, targetId: string): string {
  return highlightedTarget === targetId ? 'ring-2 ring-[#56764b] ring-offset-1' : ''
}

function computeStatusLists(state: GitState) {
  const headId = state.branches[state.currentBranch] ?? null
  const headCommit = headId ? state.commits.find((c) => c.id === headId) ?? null : null
  const headFiles = headCommit ? headCommit.files : {}

  const staged: Array<{ path: string; kind: 'new file' | 'modified' }> = []
  const modified: string[] = []
  const untracked: string[] = []

  for (const path of Object.keys(state.stagingArea).sort()) {
    if (state.stagingArea[path] !== headFiles[path]) {
      staged.push({
        path,
        kind: Object.prototype.hasOwnProperty.call(headFiles, path) ? 'modified' : 'new file',
      })
    }
  }

  for (const path of Object.keys(state.workingTree).sort()) {
    const inStage = Object.prototype.hasOwnProperty.call(state.stagingArea, path)
    const inHead = Object.prototype.hasOwnProperty.call(headFiles, path)
    if (!inStage && !inHead) {
      untracked.push(path)
    } else {
      const base = inStage ? state.stagingArea[path] : headFiles[path]
      if (state.workingTree[path] !== base) {
        modified.push(path)
      }
    }
  }

  return { staged, modified, untracked }
}

interface GraphLayoutNode {
  commit: GitCommitNode
  x: number
  y: number
  lane: number
}

function layoutCommitGraph(commits: readonly GitCommitNode[], branches: Record<string, string | null>): GraphLayoutNode[] {
  if (commits.length === 0) return []
  const mainTip = branches.main ?? null
  const mainChain = new Set<string>()
  let cursor = mainTip
  while (cursor) {
    mainChain.add(cursor)
    const c = commits.find((n) => n.id === cursor)
    cursor = c?.parents[0] ?? null
  }

  return commits.map((commit, idx) => {
    const lane = mainChain.has(commit.id) || commit.parents.length === 0 ? 0 : 1
    return {
      commit,
      lane,
      x: 44 + lane * 48,
      y: 28 + idx * 46,
    }
  })
}

export function GitWorkspace({
  state,
  onAction,
  onResetAll,
  highlightedTarget,
  devMode = false,
}: GitWorkspaceProps) {
  const [commandInput, setCommandInput] = useState('')
  const [historyIndex, setHistoryIndex] = useState<number | null>(null)
  const [selectedFile, setSelectedFile] = useState<string>(state.activeFile || 'README.md')
  const [draftContent, setDraftContent] = useState<string>(state.workingTree[state.activeFile] ?? '')
  const [creatingFile, setCreatingFile] = useState(false)
  const [newFileName, setNewFileName] = useState('')

  const [prevRevision, setPrevRevision] = useState(state.revision)
  if (state.revision !== prevRevision) {
    setPrevRevision(state.revision)
    const active = state.activeFile || Object.keys(state.workingTree)[0] || 'README.md'
    setSelectedFile(active)
    setDraftContent(state.workingTree[active] ?? '')
  }

  const terminalEndRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    terminalEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'nearest' })
  }, [state.terminalHistory.length])

  const fileList = useMemo(() => {
    const keys = new Set(Object.keys(state.workingTree))
    if (selectedFile) keys.add(selectedFile)
    return Array.from(keys).sort()
  }, [state.workingTree, selectedFile])

  const statusLists = useMemo(() => computeStatusLists(state), [state])
  const graphNodes = useMemo(() => layoutCommitGraph(state.commits, state.branches), [state.commits, state.branches])
  const nodeById = useMemo(() => new Map(graphNodes.map((n) => [n.commit.id, n])), [graphNodes])

  const fields = useMemo(() => gitFields(state as GitSimState), [state])

  const submitCommand = () => {
    const trimmed = commandInput.trim()
    if (!trimmed) return
    onAction({ type: 'run_command', target: GIT_TARGET_IDS.terminalInput, command: trimmed })
    setCommandInput('')
    setHistoryIndex(null)
  }

  const handleTerminalKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      e.preventDefault()
      submitCommand()
      return
    }
    const history = state.terminalHistory
    if (history.length === 0) return

    if (e.key === 'ArrowUp') {
      e.preventDefault()
      const nextIdx = historyIndex === null ? history.length - 1 : Math.max(0, historyIndex - 1)
      setHistoryIndex(nextIdx)
      setCommandInput(history[nextIdx].command)
    } else if (e.key === 'ArrowDown') {
      e.preventDefault()
      if (historyIndex === null) return
      if (historyIndex >= history.length - 1) {
        setHistoryIndex(null)
        setCommandInput('')
      } else {
        const nextIdx = historyIndex + 1
        setHistoryIndex(nextIdx)
        setCommandInput(history[nextIdx].command)
      }
    }
  }

  const handleSelectFile = (path: string) => {
    setSelectedFile(path)
    setDraftContent(state.workingTree[path] ?? '')
  }

  const handleSaveFile = () => {
    const targetPath = selectedFile.trim() || 'README.md'
    onAction({
      type: 'edit_file',
      target: GIT_TARGET_IDS.fileEditorSave,
      path: targetPath,
      content: draftContent,
    })
  }

  const handleCreateNewFile = () => {
    if (!creatingFile) {
      setCreatingFile(true)
      setNewFileName('notes.txt')
      return
    }
    const clean = newFileName.trim()
    if (!clean) return
    setSelectedFile(clean)
    setDraftContent('')
    setCreatingFile(false)
    setNewFileName('')
    onAction({
      type: 'edit_file',
      target: GIT_TARGET_IDS.fileEditorNew,
      path: clean,
      content: '',
    })
  }

  const svgHeight = Math.max(120, graphNodes.length * 46 + 24)

  return (
    <section
      aria-label="Git Fundamentals Simulator"
      className="flex flex-col flex-1 min-h-0 bg-[#f4f2ec] border border-black/10 rounded-lg overflow-hidden text-[#252923]"
    >
      {/* Top Header Bar */}
      <header className="px-3 py-2 bg-white/85 border-b border-black/10 flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2">
          <GitBranch className="w-4 h-4 text-[#56764b]" aria-hidden="true" />
          <span className="text-sm font-semibold tracking-tight">Git Practice Workspace</span>
          <span className="text-[11px] px-2 py-0.5 rounded-full bg-[#cedcc5]/70 text-[#252923] font-medium">
            {state.initialized ? `branch: ${state.currentBranch}` : 'not initialized'}
          </span>
        </div>
        {onResetAll && (
          <button
            type="button"
            onClick={onResetAll}
            className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded-md border border-black/10 bg-white hover:bg-[#f4f2ec] cursor-pointer"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reset repo</span>
          </button>
        )}
      </header>

      {/* Main Split Grid */}
      <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-2.5 p-2.5 overflow-y-auto lg:overflow-hidden">
        {/* Left Column: File Editor + Terminal */}
        <div className="lg:col-span-7 flex flex-col gap-2.5 min-h-0">
          {/* Working File Editor */}
          <div className="bg-white border border-black/10 rounded-lg flex flex-col min-h-[210px] shrink-0">
            <div className="px-3 py-1.5 border-b border-black/10 flex items-center justify-between gap-2 flex-wrap">
              <div className="flex items-center gap-1.5 overflow-x-auto">
                <FileCode2 className="w-3.5 h-3.5 text-[#56764b] shrink-0" aria-hidden="true" />
                {fileList.map((filePath) => (
                  <button
                    key={filePath}
                    type="button"
                    onClick={() => handleSelectFile(filePath)}
                    className={`px-2 py-0.5 text-xs rounded font-mono cursor-pointer transition-colors ${
                      selectedFile === filePath
                        ? 'bg-[#cedcc5] text-[#252923] font-semibold'
                        : 'bg-[#f4f2ec] text-neutral-600 hover:text-[#252923]'
                    }`}
                  >
                    {filePath}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-1.5">
                {creatingFile ? (
                  <div className="flex items-center gap-1">
                    <input
                      type="text"
                      value={newFileName}
                      onChange={(e) => setNewFileName(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') handleCreateNewFile()
                        if (e.key === 'Escape') setCreatingFile(false)
                      }}
                      placeholder="filename.txt"
                      aria-label="New file path"
                      className="w-28 px-2 py-0.5 text-xs font-mono border border-black/15 rounded bg-[#f4f2ec]"
                    />
                    <button
                      type="button"
                      data-sherpa-target={GIT_TARGET_IDS.fileEditorNew}
                      onClick={handleCreateNewFile}
                      className={`px-2 py-0.5 text-xs font-medium rounded bg-[#56764b] text-white hover:bg-[#47633d] cursor-pointer ${highlightClass(highlightedTarget, GIT_TARGET_IDS.fileEditorNew)}`}
                    >
                      Create
                    </button>
                  </div>
                ) : (
                  <button
                    type="button"
                    data-sherpa-target={GIT_TARGET_IDS.fileEditorNew}
                    onClick={handleCreateNewFile}
                    className={`inline-flex items-center gap-1 px-2 py-1 text-xs font-medium rounded border border-black/10 bg-[#f4f2ec] hover:bg-[#cedcc5]/50 cursor-pointer ${highlightClass(highlightedTarget, GIT_TARGET_IDS.fileEditorNew)}`}
                  >
                    <FilePlus2 className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>New file</span>
                  </button>
                )}

                <button
                  type="button"
                  data-sherpa-target={GIT_TARGET_IDS.fileEditorSave}
                  onClick={handleSaveFile}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded bg-[#56764b] text-white hover:bg-[#47633d] cursor-pointer ${highlightClass(highlightedTarget, GIT_TARGET_IDS.fileEditorSave)}`}
                >
                  <Save className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Save</span>
                </button>
              </div>
            </div>

            <textarea
              data-sherpa-target={GIT_TARGET_IDS.fileEditorInput}
              aria-label={`Working file editor for ${selectedFile}`}
              value={draftContent}
              onChange={(e) => setDraftContent(e.target.value)}
              placeholder={`Edit ${selectedFile} here, then click Save...`}
              rows={5}
              className={`w-full flex-1 p-2.5 text-xs font-mono bg-white text-[#252923] resize-none focus:outline-none rounded-b-lg ${highlightClass(highlightedTarget, GIT_TARGET_IDS.fileEditorInput)}`}
            />
          </div>

          {/* Interactive Terminal */}
          <div className="flex-1 min-h-[220px] bg-[#252923] text-[#f4f2ec] rounded-lg border border-black/15 flex flex-col overflow-hidden">
            <div className="px-3 py-1.5 border-b border-white/10 flex items-center justify-between text-xs text-[#cedcc5]">
              <div className="flex items-center gap-1.5 font-medium">
                <Terminal className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Git Terminal</span>
              </div>
              <span className="text-[11px] text-white/60">Use ↑ / ↓ for command history</span>
            </div>

            <div
              data-sherpa-target={GIT_TARGET_IDS.terminalOutput}
              className={`flex-1 min-h-0 overflow-y-auto p-3 font-mono text-xs space-y-2 ${highlightClass(highlightedTarget, GIT_TARGET_IDS.terminalOutput)}`}
            >
              {state.terminalHistory.length === 0 ? (
                <p className="text-white/50">
                  Type a git command below (for example: <span className="text-[#cedcc5]">git init</span> or{' '}
                  <span className="text-[#cedcc5]">git status</span>).
                </p>
              ) : (
                state.terminalHistory.map((entry, idx) => (
                  <div key={idx} className="space-y-0.5">
                    <div className="text-[#cedcc5]">
                      <span className="opacity-70">$ </span>
                      <span>{entry.command}</span>
                    </div>
                    <pre
                      className={`whitespace-pre-wrap break-words pl-3 text-[11px] leading-relaxed ${
                        entry.ok ? 'text-[#f4f2ec]/90' : 'text-amber-300'
                      }`}
                    >
                      {entry.output}
                    </pre>
                  </div>
                ))
              )}
              <div ref={terminalEndRef} />
            </div>

            <div className="px-3 py-2 border-t border-white/10 bg-black/20 flex items-center gap-2">
              <span className="font-mono text-xs text-[#cedcc5] shrink-0">
                {state.initialized ? `(${state.currentBranch}) $` : '$'}
              </span>
              <input
                type="text"
                data-sherpa-target={GIT_TARGET_IDS.terminalInput}
                aria-label="Git command input"
                value={commandInput}
                onChange={(e) => setCommandInput(e.target.value)}
                onKeyDown={handleTerminalKeyDown}
                placeholder="git status"
                className={`flex-1 bg-transparent text-xs font-mono text-[#f4f2ec] placeholder:text-white/35 focus:outline-none px-1.5 py-1 rounded ${highlightClass(highlightedTarget, GIT_TARGET_IDS.terminalInput)}`}
              />
              <button
                type="button"
                onClick={submitCommand}
                className="px-2.5 py-1 text-xs font-medium rounded bg-[#56764b] text-white hover:bg-[#6a8f5d] cursor-pointer"
              >
                Run
              </button>
            </div>
          </div>
        </div>

        {/* Right Column: Status, Commit Graph, Remote */}
        <div className="lg:col-span-5 flex flex-col gap-2.5 min-h-0 overflow-y-auto">
          {/* Staging & Status Inspector */}
          <div
            data-sherpa-target={GIT_TARGET_IDS.statusPanel}
            className={`bg-white border border-black/10 rounded-lg p-3 space-y-2 ${highlightClass(highlightedTarget, GIT_TARGET_IDS.statusPanel)}`}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-neutral-600">
                Working Tree &amp; Staging
              </h2>
              <span className="text-[11px] font-mono text-neutral-600">
                {statusLists.staged.length} staged · {statusLists.modified.length} modified · {statusLists.untracked.length}{' '}
                untracked
              </span>
            </div>

            <div className="space-y-1.5 text-xs">
              {statusLists.staged.length > 0 && (
                <div>
                  <div className="text-[11px] font-semibold text-[#56764b] mb-0.5">Staged (Index)</div>
                  <ul className="space-y-0.5">
                    {statusLists.staged.map((s) => (
                      <li key={s.path} className="flex items-center justify-between font-mono text-[11px] bg-[#cedcc5]/40 px-2 py-0.5 rounded">
                        <span>{s.path}</span>
                        <span className="text-[#56764b]">{s.kind}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {statusLists.modified.length > 0 && (
                <div>
                  <div className="text-[11px] font-semibold text-amber-700 mb-0.5">Modified (Unstaged)</div>
                  <ul className="space-y-0.5">
                    {statusLists.modified.map((m) => (
                      <li key={m} className="flex items-center justify-between font-mono text-[11px] bg-amber-50 px-2 py-0.5 rounded">
                        <span>{m}</span>
                        <span className="text-amber-700">modified</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {statusLists.untracked.length > 0 && (
                <div>
                  <div className="text-[11px] font-semibold text-neutral-600 mb-0.5">Untracked</div>
                  <ul className="space-y-0.5">
                    {statusLists.untracked.map((u) => (
                      <li key={u} className="flex items-center justify-between font-mono text-[11px] bg-[#f4f2ec] px-2 py-0.5 rounded">
                        <span>{u}</span>
                        <span className="text-neutral-600">untracked</span>
                      </li>
                    ))}
                  </ul>
                </div>
              )}

              {statusLists.staged.length === 0 && statusLists.modified.length === 0 && statusLists.untracked.length === 0 && (
                <p className="text-[11px] text-neutral-600">
                  {state.initialized ? 'Working tree clean.' : 'Initialize a repository or save a file to begin.'}
                </p>
              )}
            </div>
          </div>

          {/* SVG Commit Graph */}
          <div
            data-sherpa-target={GIT_TARGET_IDS.graphPanel}
            className={`bg-white border border-black/10 rounded-lg p-3 flex-1 min-h-[160px] flex flex-col ${highlightClass(highlightedTarget, GIT_TARGET_IDS.graphPanel)}`}
          >
            <div className="flex items-center justify-between mb-1.5">
              <div className="flex items-center gap-1.5">
                <GitCommitHorizontal className="w-3.5 h-3.5 text-[#56764b]" aria-hidden="true" />
                <h2 className="text-xs font-semibold uppercase tracking-wider text-neutral-600">Commit Graph</h2>
              </div>
              <span className="text-[11px] font-mono text-neutral-600">{state.commits.length} commit(s)</span>
            </div>

            {graphNodes.length === 0 ? (
              <div className="flex-1 flex items-center justify-center text-xs text-neutral-600 py-6">
                No commits yet. Stage files and run <code className="mx-1 font-mono text-[#56764b]">git commit</code>.
              </div>
            ) : (
              <div className="flex-1 overflow-y-auto">
                <svg width="100%" height={svgHeight} viewBox={`0 0 340 ${svgHeight}`} className="overflow-visible">
                  {/* Edges */}
                  {graphNodes.map((node) =>
                    node.commit.parents.map((pId) => {
                      const parent = nodeById.get(pId)
                      if (!parent) return null
                      return (
                        <path
                          key={`${node.commit.id}-${pId}`}
                          d={`M ${node.x} ${node.y} C ${node.x} ${(node.y + parent.y) / 2}, ${parent.x} ${(node.y + parent.y) / 2}, ${parent.x} ${parent.y}`}
                          fill="none"
                          stroke={node.lane === 0 && parent.lane === 0 ? '#56764b' : '#8b9d83'}
                          strokeWidth={2}
                        />
                      )
                    }),
                  )}

                  {/* Nodes + Branch Badges */}
                  {graphNodes.map((node) => {
                    const pointingBranches = Object.entries(state.branches)
                      .filter(([, cid]) => cid === node.commit.id)
                      .map(([bName]) => bName)
                    const isHead = state.branches[state.currentBranch] === node.commit.id
                    return (
                      <g key={node.commit.id}>
                        <circle
                          cx={node.x}
                          cy={node.y}
                          r={8}
                          fill={isHead ? '#56764b' : '#cedcc5'}
                          stroke="#252923"
                          strokeWidth={1.5}
                        />
                        <text
                          x={node.x + 16}
                          y={node.y + 4}
                          fontSize={11}
                          fontFamily="monospace"
                          fill="#252923"
                          fontWeight={isHead ? '700' : '500'}
                        >
                          {node.commit.id}
                        </text>
                        <text x={node.x + 74} y={node.y + 4} fontSize={11} fill="#4b5563">
                          {node.commit.message.length > 22
                            ? `${node.commit.message.slice(0, 22)}…`
                            : node.commit.message}
                        </text>
                        {pointingBranches.length > 0 && (
                          <text x={node.x + 16} y={node.y - 11} fontSize={10} fontFamily="monospace" fill="#56764b" fontWeight="600">
                            {pointingBranches
                              .map((b) => (b === state.currentBranch ? `HEAD → ${b}` : b))
                              .join(', ')}
                          </text>
                        )}
                      </g>
                    )
                  })}
                </svg>
              </div>
            )}
          </div>

          {/* Simulated Remote Origin */}
          <div
            data-sherpa-target={GIT_TARGET_IDS.remotePanel}
            className={`bg-white border border-black/10 rounded-lg p-3 space-y-1.5 ${highlightClass(highlightedTarget, GIT_TARGET_IDS.remotePanel)}`}
          >
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-1.5">
                <Globe className="w-3.5 h-3.5 text-[#56764b]" aria-hidden="true" />
                <h2 className="text-xs font-semibold uppercase tracking-wider text-neutral-600">Remote Origin</h2>
              </div>
              <span className="text-[11px] font-mono text-neutral-600">
                pushed: {state.pushedCount} · {state.fetched ? 'fetched' : 'not fetched'}
              </span>
            </div>

            {state.remoteUrl ? (
              <div className="text-xs space-y-1">
                <div className="font-mono text-[11px] bg-[#f4f2ec] px-2 py-1 rounded truncate">
                  origin → {state.remoteUrl}
                </div>
                {Object.keys(state.remoteBranches).length > 0 && (
                  <div className="flex flex-wrap gap-1">
                    {Object.entries(state.remoteBranches).map(([ref, cid]) => (
                      <span key={ref} className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-[#cedcc5]/60">
                        {ref} ({cid ?? 'none'})
                      </span>
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <p className="text-[11px] text-neutral-600">
                No remote configured. Use <code className="font-mono">git remote add origin &lt;url&gt;</code> or{' '}
                <code className="font-mono">git clone &lt;url&gt;</code>.
              </p>
            )}
          </div>
        </div>
      </div>

      {/* Footer / Dev Diagnostics */}
      {(devMode || Boolean(state.lastAction && 'message' in state.lastAction && state.lastAction.message)) && (
        <footer className="px-3 py-1 border-t border-black/10 bg-white/85 flex items-center justify-between text-xs shrink-0">
          {devMode ? (
            <span className="text-neutral-600 font-mono text-[11px]">
              init={String(fields['git.initialized'])} branch={String(fields['git.currentBranch'])} commits=
              {String(fields['git.commitCount'])} rev={state.revision}
            </span>
          ) : (
            <span />
          )}
        </footer>
      )}
    </section>
  )
}
