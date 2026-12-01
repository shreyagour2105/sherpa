import type { TutorAnswerOrigin, TutorContext } from '@sherpa/shared'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { Ecto } from '../ecto/Ecto'
import { ectoMood } from '../ecto/ectoMood'
import { suggestedQuestions } from './suggestedQuestions'
import { useTutor, voiceInputSupported, type TutorPhase } from './useTutor'

const PHASE_LABEL: Record<TutorPhase, string> = {
  idle: '',
  recording: 'Listening… press Stop when you’re done',
  transcribing: 'Transcribing your question…',
  thinking: 'Ecto is thinking…',
  generating_speech: 'Generating speech…',
  buffering: 'Buffering audio…',
  speaking: 'Ecto is answering aloud',
  error: '',
}

export interface TutorPanelProps {
  getContext: () => TutorContext
  /** Context snapshot for rendering suggestions (re-rendered as the lesson changes). */
  context: TutorContext
  onRecordingStart?: () => void
  onSessionIdle?: () => void
  onPhaseChange?: (phase: TutorPhase) => void
}

function SourceTag({ source, origin }: { source: 'live' | 'fallback'; origin?: TutorAnswerOrigin }) {
  if (source === 'live') {
    const label =
      origin === 'live_gemini'
        ? 'Live Gemini answer'
        : origin === 'live_bedrock'
          ? 'Live Bedrock answer'
          : origin === 'fallback_provider'
            ? 'Fallback AI provider'
            : 'Live AI answer'
    return <span className="text-[10px] text-[#252923]/75">{label}</span>
  }
  const label = origin === 'unavailable_fallback' ? 'AI unavailable — offline notice' : 'Offline reviewed answer'
  return <span className="rounded bg-[#F4F2EC] px-1 text-[10px] font-medium text-[#6b4f1d]">{label}</span>
}

export function TutorPanel({ getContext, context, onRecordingStart, onSessionIdle, onPhaseChange }: TutorPanelProps) {
  const [open, setOpen] = useState(false)
  const [speakAnswers, setSpeakAnswers] = useState(true)
  const [reviewTranscript, setReviewTranscript] = useState(false)
  const [draft, setDraft] = useState('')
  const reduceMotion = useReducedMotion()
  const inputRef = useRef<HTMLTextAreaElement>(null)
  const listRef = useRef<HTMLOListElement>(null)
  const pressStartRef = useRef<number | null>(null)
  const panelId = useId()
  const tutor = useTutor({
    getContext,
    speakAnswers,
    reviewTranscript,
    onTranscriptReady: (text) => {
      setDraft(text)
      inputRef.current?.focus()
    },
    lessonId: context.lessonId,
    onRecordingStart,
    onSessionIdle,
  })
  const busy = tutor.phase === 'transcribing' || tutor.phase === 'thinking' || tutor.phase === 'generating_speech' || tutor.phase === 'buffering'
  const canVoice = voiceInputSupported()

  useEffect(() => {
    onPhaseChange?.(tutor.phase)
  }, [onPhaseChange, tutor.phase])

  useEffect(() => {
    listRef.current?.lastElementChild?.scrollIntoView?.({ block: 'nearest' })
  }, [tutor.messages.length])

  useEffect(() => {
    if (open) inputRef.current?.focus()
  }, [open])

  const submit = (e: FormEvent) => {
    e.preventDefault()
    if (!draft.trim() || busy) return
    void tutor.ask(draft)
    setDraft('')
  }

  const mood = ectoMood({
    lessonStatus: context.lessonStatus,
    tutor: tutor.phase,
    speaking: false,
    demonstrating: false,
    hasMistake: false,
  })

  return (
    <div className="pointer-events-none fixed bottom-4 right-4 z-50 flex flex-col items-end gap-2">
      <AnimatePresence>
        {open && (
          <motion.section
            id={panelId}
            aria-label="Ask Ecto"
            className="pointer-events-auto flex max-h-[min(560px,calc(100vh-6rem))] w-[min(380px,calc(100vw-2rem))] flex-col overflow-hidden rounded-xl border border-[#252923]/15 bg-white shadow-[0_12px_40px_-12px_rgba(37,41,35,0.35)]"
            initial={reduceMotion ? false : { opacity: 0, y: 8, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduceMotion ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.98 }}
            transition={{ duration: 0.16 }}
            onKeyDown={(e) => {
              if (e.key === 'Escape') setOpen(false)
            }}
          >
            <header className="flex items-center justify-between gap-2 border-b border-[#252923]/10 px-3 py-2">
              <div className="flex items-center gap-2">
                <Ecto size={28} mood={mood} mouth={tutor.level} />
                <div className="leading-tight">
                  <h2 className="text-sm font-semibold">Ask Ecto</h2>
                  <p className="text-[11px] text-[#252923]/70">Knows your step: {context.stepTitle}</p>
                </div>
              </div>
              <div className="flex items-center gap-1">
                <label className="flex cursor-pointer items-center gap-1.5 rounded px-1.5 py-1 text-[11px] text-[#252923]/80 hover:bg-[#F4F2EC]">
                  <input
                    type="checkbox"
                    checked={speakAnswers}
                    onChange={(e) => setSpeakAnswers(e.target.checked)}
                    className="accent-[#56764B]"
                  />
                  Speak answers
                </label>
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  className="cursor-pointer rounded px-2 py-1 text-sm text-[#252923]/70 hover:bg-[#F4F2EC]"
                  aria-label="Close Ask Ecto"
                >
                  ✕
                </button>
              </div>
            </header>

            <ol ref={listRef} className="flex-1 space-y-2 overflow-y-auto px-3 py-3" aria-live="polite" aria-label="Conversation">
              {tutor.messages.length === 0 && (
                <li className="text-xs leading-relaxed text-[#252923]/70">
                  Ask about the step you’re on. Your work stays exactly where it is.
                </li>
              )}
              {tutor.messages.map((m) => (
                <li key={m.id} className={m.role === 'learner' ? 'flex justify-end' : 'flex justify-start'}>
                  <div
                    className={[
                      'max-w-[85%] rounded-lg px-2.5 py-1.5 text-sm leading-relaxed',
                      m.role === 'learner' ? 'bg-[#252923] text-[#F4F2EC]' : 'bg-[#F4F2EC] text-[#252923]',
                    ].join(' ')}
                  >
                    <span className="sr-only">{m.role === 'learner' ? 'You asked: ' : 'Ecto: '}</span>
                    {m.text}
                    {m.role === 'learner' && m.viaVoice && <span className="ml-1 text-[10px] opacity-70">(spoken)</span>}
                    {m.role === 'ecto' && (
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        {m.source && <SourceTag source={m.source} origin={m.origin} />}
                        {m.audioUnavailable && (
                          <span className="text-[10px] text-[#252923]/75">{m.audioNotice ?? 'Spoken answer unavailable'}</span>
                        )}
                      </div>
                    )}
                  </div>
                </li>
              ))}
            </ol>

            <div className="border-t border-[#252923]/10 px-3 py-2">
              <p role="status" className="min-h-4 text-[11px] text-[#3f5a37]">
                {PHASE_LABEL[tutor.phase]}
              </p>
              {tutor.error && (
                <div role="alert" className="mb-2 flex items-start justify-between gap-2 rounded border border-red-200 bg-red-50 px-2 py-1.5 text-xs text-red-800">
                  <span>{tutor.error.message}</span>
                  {tutor.error.retry && (
                    <button type="button" onClick={tutor.error.retry} className="shrink-0 cursor-pointer font-semibold underline">
                      Retry
                    </button>
                  )}
                </div>
              )}

              {tutor.phase !== 'recording' && (
                <div className="mb-2 flex flex-wrap gap-1.5" aria-label="Suggested questions">
                  {suggestedQuestions(context).map((q) => (
                    <button
                      key={q}
                      type="button"
                      disabled={busy}
                      onClick={() => void tutor.ask(q)}
                      className="cursor-pointer rounded-full border border-[#252923]/15 px-2.5 py-1 text-xs text-[#252923] hover:border-[#56764B] hover:bg-[#CEDCC5]/40 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {q}
                    </button>
                  ))}
                </div>
              )}

              <form onSubmit={submit} className="flex items-end gap-1.5">
                <label htmlFor={`${panelId}-q`} className="sr-only">
                  Type a question for Ecto
                </label>
                <textarea
                  id={`${panelId}-q`}
                  ref={inputRef}
                  rows={1}
                  maxLength={1000}
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' && !e.shiftKey) submit(e)
                  }}
                  placeholder={tutor.pendingTranscript ? 'Edit your transcription…' : 'Type a question…'}
                  className="max-h-24 min-h-9 flex-1 resize-none rounded-md border border-[#252923]/20 px-2.5 py-2 text-sm outline-none focus-visible:border-[#56764B] focus-visible:ring-2 focus-visible:ring-[#56764B]/30"
                />
                {tutor.phase === 'recording' ? (
                  <button
                    type="button"
                    onClick={tutor.stopRecording}
                    className="h-9 cursor-pointer rounded-md bg-red-700 px-3 text-xs font-semibold text-white hover:bg-red-800"
                  >
                    Stop
                  </button>
                ) : (
                  <button
                    type="button"
                    onPointerDown={() => {
                      pressStartRef.current = Date.now()
                    }}
                    onPointerUp={() => {
                      const started = pressStartRef.current
                      pressStartRef.current = null
                      if (started && Date.now() - started > 350 && tutor.phase === 'recording') {
                        tutor.stopRecording()
                      }
                    }}
                    onClick={() => void tutor.startRecording()}
                    disabled={busy || !canVoice}
                    title={canVoice ? 'Click to record or hold for push-to-talk' : 'Voice input is not supported in this browser'}
                    className="h-9 cursor-pointer rounded-md border border-[#252923]/20 px-2.5 text-xs font-medium hover:bg-[#F4F2EC] disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    <span aria-hidden="true">🎙</span> Voice
                  </button>
                )}
                <button
                  type="submit"
                  disabled={busy || !draft.trim()}
                  className="h-9 cursor-pointer rounded-md bg-[#252923] px-3 text-xs font-semibold text-[#F4F2EC] hover:bg-[#3a3f37] disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Ask
                </button>
              </form>

              <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px]">
                <button
                  type="button"
                  onClick={() => void tutor.replayAnswer()}
                  disabled={!tutor.hasAnswer || busy || tutor.phase === 'recording'}
                  className="cursor-pointer text-[#3f5a37] underline-offset-2 hover:underline disabled:cursor-not-allowed disabled:text-[#252923]/40 disabled:no-underline"
                >
                  Replay answer
                </button>
                <button
                  type="button"
                  onClick={tutor.stopAudio}
                  disabled={tutor.phase !== 'speaking' && tutor.phase !== 'generating_speech' && tutor.phase !== 'buffering'}
                  className="cursor-pointer text-[#3f5a37] underline-offset-2 hover:underline disabled:cursor-not-allowed disabled:text-[#252923]/40 disabled:no-underline"
                >
                  Stop audio
                </button>
                <label className="flex cursor-pointer items-center gap-1 text-[#252923]/75">
                  <input
                    type="checkbox"
                    checked={reviewTranscript}
                    onChange={(e) => setReviewTranscript(e.target.checked)}
                    className="accent-[#56764B]"
                  />
                  Edit voice
                </label>
                {speakAnswers && (
                  <div className="ml-auto flex items-center gap-1.5 text-[#252923]/75">
                    <label className="sr-only" htmlFor={`${panelId}-vol`}>
                      Volume
                    </label>
                    <input
                      id={`${panelId}-vol`}
                      type="range"
                      min={0}
                      max={1}
                      step={0.1}
                      value={tutor.volume}
                      onChange={(e) => tutor.setVolume(Number(e.target.value))}
                      aria-label="Voice volume"
                      className="w-12 accent-[#56764B]"
                    />
                    <select
                      aria-label="Playback speed"
                      value={tutor.playbackRate}
                      onChange={(e) => tutor.setPlaybackRate(Number(e.target.value))}
                      className="rounded border border-[#252923]/15 bg-white px-1 py-0.5 text-[10px]"
                    >
                      <option value={0.85}>0.85x</option>
                      <option value={1}>1x</option>
                      <option value={1.25}>1.25x</option>
                      <option value={1.5}>1.5x</option>
                    </select>
                  </div>
                )}
                {(busy || tutor.phase === 'recording') && (
                  <button type="button" onClick={tutor.cancel} className="cursor-pointer text-[#252923]/70 hover:underline">
                    Cancel
                  </button>
                )}
              </div>
            </div>
          </motion.section>
        )}
      </AnimatePresence>

      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
        className="pointer-events-auto flex cursor-pointer items-center gap-2 rounded-full border border-[#252923]/15 bg-[#252923] py-1.5 pl-1.5 pr-4 text-sm font-medium text-[#F4F2EC] shadow-[0_8px_24px_-10px_rgba(37,41,35,0.6)] hover:bg-[#3a3f37] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#56764B]"
      >
        <span className="flex h-7 w-7 items-center justify-center rounded-full bg-white">
          <Ecto size={22} mood={mood} mouth={tutor.level} />
        </span>
        {tutor.phase === 'recording' ? 'Listening…' : busy ? 'Thinking…' : open ? 'Hide Ecto' : 'Ask Ecto'}
      </button>
    </div>
  )
}
