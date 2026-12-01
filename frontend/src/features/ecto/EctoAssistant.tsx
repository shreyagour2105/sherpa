import type { ResponseSource, TutorContext } from '@sherpa/shared'
import { Lightbulb, MessageSquare, Mic, MicOff, Play, Send, Sparkles, Square, Volume2, X } from 'lucide-react'
import { AnimatePresence, motion } from 'motion/react'
import { useEffect, useRef, useState } from 'react'
import { askTutor, requestTutorHint, transcribeAudio } from '../../services/apiClient'
import { speakNarration, startMicrophoneCapture, type MicRecorder, type SpeechHandle } from '../../services/voiceController'
import { EctoAvatar, type EctoState } from './EctoAvatar'

export interface ChatMessage {
  id: string
  role: 'user' | 'ecto'
  text: string
  source?: ResponseSource
  suggestedTarget?: string
}

interface EctoAssistantProps {
  context: TutorContext
  ectoState: EctoState
  narrationEnabled: boolean
  reducedMotion: boolean
  onShowMe: () => void
  onShowHint: () => void
  onHighlightTarget?: (targetId: string | null) => void
  onSpeakingChange?: (speaking: boolean, level: number) => void
}

const STATE_LABEL: Record<EctoState, string> = {
  idle: 'Ready to help',
  demonstrating: 'Showing step',
  listening: 'Listening…',
  thinking: 'Thinking…',
  speaking: 'Speaking…',
  waiting: 'Waiting for your action',
  success: 'Nice work!',
  incorrect: 'Let’s check that',
}

function suggestedQuestionsFor(context: TutorContext): string[] {
  const mode = context.simulatorState['mode']
  if (mode === 'sketch') {
    return [
      "Why can't I extrude this yet?",
      'How do I set exact dimensions?',
      "What's a common mistake here?",
    ]
  }
  if (context.stepId === 'apply-fillet' || context.stepId === 'select-edge') {
    return [
      'Why does fillet radius have a limit?',
      'Which edge should I pick?',
      'What does this step do?',
    ]
  }
  return [
    'What does this step do?',
    "What's a common mistake here?",
    'Can you give me a hint?',
  ]
}

export function EctoAssistant({
  context,
  ectoState,
  narrationEnabled,
  reducedMotion,
  onShowMe,
  onShowHint,
  onHighlightTarget,
  onSpeakingChange,
}: EctoAssistantProps) {
  const [open, setOpen] = useState(false)
  const [input, setInput] = useState('')
  const [messages, setMessages] = useState<ChatMessage[]>([])
  const [busy, setBusy] = useState<'thinking' | 'listening' | null>(null)
  const [speaking, setSpeaking] = useState(false)
  const [audioLevel, setAudioLevel] = useState(0)
  const [voiceError, setVoiceError] = useState<string | null>(null)

  const speechRef = useRef<SpeechHandle | null>(null)
  const micRef = useRef<MicRecorder | null>(null)
  const scrollRef = useRef<HTMLDivElement | null>(null)
  const msgSeqRef = useRef(0)
  const nextMsgId = (prefix: string) => {
    msgSeqRef.current += 1
    return `${prefix}-${msgSeqRef.current}`
  }

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight
    }
  }, [messages, open])

  useEffect(() => {
    return () => {
      speechRef.current?.stop()
      micRef.current?.cancel()
    }
  }, [])

  const effectiveState: EctoState =
    busy === 'listening'
      ? 'listening'
      : busy === 'thinking'
        ? 'thinking'
        : speaking
          ? 'speaking'
          : ectoState

  const stopSpeaking = () => {
    speechRef.current?.stop()
    speechRef.current = null
    setSpeaking(false)
    setAudioLevel(0)
    onSpeakingChange?.(false, 0)
  }

  const playResponse = (text: string) => {
    stopSpeaking()
    if (!narrationEnabled) return
    setSpeaking(true)
    onSpeakingChange?.(true, 0.4)
    const handle = speakNarration(text, {
      enabled: true,
      onLevel: (lvl) => {
        setAudioLevel(lvl)
        onSpeakingChange?.(true, lvl)
      },
    })
    speechRef.current = handle
    void handle.done.then(() => {
      if (speechRef.current === handle) {
        speechRef.current = null
        setSpeaking(false)
        setAudioLevel(0)
        onSpeakingChange?.(false, 0)
      }
    })
  }

  const sendQuestion = async (rawText: string) => {
    const question = rawText.trim()
    if (!question || busy) return
    setVoiceError(null)
    setInput('')
    stopSpeaking()

    const userMsg: ChatMessage = { id: nextMsgId('u'), role: 'user', text: question }
    setMessages((prev) => [...prev, userMsg])
    setBusy('thinking')

    try {
      const reply = await askTutor(question, context)
      const ectoMsg: ChatMessage = {
        id: nextMsgId('e'),
        role: 'ecto',
        text: reply.answer,
        source: reply.source,
        suggestedTarget: reply.suggestedTarget,
      }
      setMessages((prev) => [...prev, ectoMsg])
      if (reply.suggestedTarget) {
        onHighlightTarget?.(reply.suggestedTarget)
      }
      playResponse(reply.answer)
    } finally {
      setBusy(null)
    }
  }

  const handleHintClick = async () => {
    onShowHint()
    if (busy) return
    setBusy('thinking')
    try {
      const res = await requestTutorHint(context)
      setMessages((prev) => [
        ...prev,
        { id: nextMsgId('h'), role: 'ecto', text: res.hint, source: res.source, suggestedTarget: res.suggestedTarget },
      ])
      if (res.suggestedTarget) onHighlightTarget?.(res.suggestedTarget)
      playResponse(res.hint)
    } finally {
      setBusy(null)
    }
  }

  const toggleMic = async () => {
    setVoiceError(null)
    if (busy === 'listening' && micRef.current) {
      setBusy('thinking')
      try {
        const blob = await micRef.current.stop()
        micRef.current = null
        if (!blob) {
          setVoiceError('No audio was captured. Try speaking again or type your question.')
          setBusy(null)
          return
        }
        const stt = await transcribeAudio(blob)
        if (!stt || !stt.transcript.trim()) {
          setVoiceError('Speech-to-text is unavailable right now. Please type your question below.')
          setBusy(null)
          return
        }
        setBusy(null)
        await sendQuestion(stt.transcript)
      } catch {
        setBusy(null)
        setVoiceError('Could not transcribe audio. Please type your question.')
      }
      return
    }

    stopSpeaking()
    try {
      const recorder = await startMicrophoneCapture()
      micRef.current = recorder
      setBusy('listening')
    } catch (err) {
      setVoiceError(err instanceof Error ? err.message : 'Microphone permission was denied.')
      setBusy(null)
    }
  }

  const lastEctoMessage = [...messages].reverse().find((m) => m.role === 'ecto')
  const suggestions = suggestedQuestionsFor(context)

  return (
    <div className="fixed bottom-4 right-4 z-40 flex flex-col items-end gap-2">
      <AnimatePresence>
        {open && (
          <motion.section
            aria-label="Ecto AI tutor"
            initial={reducedMotion ? { opacity: 1 } : { opacity: 0, y: 12, scale: 0.97 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reducedMotion ? { opacity: 0 } : { opacity: 0, y: 8, scale: 0.97 }}
            transition={{ duration: 0.16 }}
            className="w-80 sm:w-96 max-h-[440px] flex flex-col bg-white border border-black/15 rounded-xl shadow-lg overflow-hidden"
          >
            {/* Header */}
            <header className="px-3 py-2 bg-[#f4f2ec] border-b border-black/10 flex items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <EctoAvatar state={effectiveState} size={30} audioLevel={audioLevel} reducedMotion={reducedMotion} />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#252923] leading-tight">Ecto</div>
                  <div className="text-[11px] text-neutral-600 truncate">{STATE_LABEL[effectiveState]}</div>
                </div>
              </div>
              <div className="flex items-center gap-1">
                {speaking && (
                  <button
                    type="button"
                    onClick={stopSpeaking}
                    aria-label="Stop speaking"
                    className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded border border-black/15 bg-white hover:bg-neutral-100 cursor-pointer"
                  >
                    <Square className="w-3 h-3 fill-current" aria-hidden="true" />
                    <span>Stop</span>
                  </button>
                )}
                {!speaking && lastEctoMessage && (
                  <button
                    type="button"
                    onClick={() => playResponse(lastEctoMessage.text)}
                    aria-label="Replay last response"
                    title="Replay last response"
                    className="p-1.5 rounded text-neutral-600 hover:text-[#252923] hover:bg-black/5 cursor-pointer"
                  >
                    <Volume2 className="w-3.5 h-3.5" aria-hidden="true" />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setOpen(false)}
                  aria-label="Close Ecto panel"
                  className="p-1.5 rounded text-neutral-600 hover:text-[#252923] hover:bg-black/5 cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" aria-hidden="true" />
                </button>
              </div>
            </header>

            {/* Quick tutor actions */}
            <div className="px-3 py-1.5 border-b border-black/10 bg-white flex items-center gap-1.5">
              <button
                type="button"
                onClick={onShowMe}
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded border border-black/15 bg-[#f4f2ec] hover:bg-[#cedcc5]/50 cursor-pointer"
              >
                <Play className="w-3 h-3" aria-hidden="true" />
                <span>Show me</span>
              </button>
              <button
                type="button"
                onClick={handleHintClick}
                className="inline-flex items-center gap-1 px-2 py-1 text-[11px] font-medium rounded border border-[#56764b]/35 bg-[#cedcc5]/35 hover:bg-[#cedcc5]/60 cursor-pointer"
              >
                <Lightbulb className="w-3 h-3" aria-hidden="true" />
                <span>Hint</span>
              </button>
              {(speaking || busy === 'listening') && (
                <div className="ml-auto flex items-center gap-0.5 h-4" aria-label="Voice activity waveform">
                  {[0.4, 0.9, 0.6, 1, 0.5].map((mult, i) => (
                    <span
                      key={i}
                      className="w-0.5 rounded-full bg-[#56764b] transition-all duration-100"
                      style={{ height: `${Math.max(4, Math.round((busy === 'listening' ? 0.7 : audioLevel) * 14 * mult))}px` }}
                    />
                  ))}
                </div>
              )}
            </div>

            {/* Conversation history */}
            <div ref={scrollRef} className="flex-1 overflow-y-auto p-3 space-y-2.5 text-xs bg-white min-h-[150px]">
              {messages.length === 0 ? (
                <div className="space-y-2">
                  <p className="text-neutral-600 leading-relaxed">
                    Ask me anything about <strong>{context.stepTitle}</strong>, or pick a question below.
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {suggestions.map((q) => (
                      <button
                        key={q}
                        type="button"
                        onClick={() => void sendQuestion(q)}
                        className="text-left px-2.5 py-1.5 text-[11px] rounded-md border border-black/12 bg-[#f4f2ec]/70 hover:bg-[#cedcc5]/45 text-[#252923] cursor-pointer"
                      >
                        {q}
                      </button>
                    ))}
                  </div>
                </div>
              ) : (
                messages.map((msg) => (
                  <div key={msg.id} className={msg.role === 'user' ? 'flex justify-end' : 'flex justify-start'}>
                    <div
                      className={`max-w-[88%] rounded-lg px-2.5 py-2 leading-relaxed ${
                        msg.role === 'user'
                          ? 'bg-[#252923] text-white'
                          : 'bg-[#f4f2ec] text-[#252923] border border-black/10'
                      }`}
                    >
                      <p>{msg.text}</p>
                      {msg.role === 'ecto' && msg.source && (
                        <div className="mt-1 flex items-center gap-1 text-[10px] text-neutral-500">
                          <Sparkles className="w-2.5 h-2.5" aria-hidden="true" />
                          <span>{msg.source === 'live' ? 'Live AI' : 'Lesson guide (offline)'}</span>
                        </div>
                      )}
                    </div>
                  </div>
                ))
              )}

              {busy === 'thinking' && (
                <p className="text-[11px] text-neutral-500 italic">Ecto is thinking…</p>
              )}
              {voiceError && (
                <p role="alert" className="text-[11px] text-red-700 bg-red-50 border border-red-200 rounded px-2 py-1">
                  {voiceError}
                </p>
              )}
            </div>

            {/* Input bar */}
            <form
              onSubmit={(e) => {
                e.preventDefault()
                void sendQuestion(input)
              }}
              className="p-2 border-t border-black/10 bg-[#f4f2ec]/60 flex items-center gap-1.5"
            >
              <button
                type="button"
                onClick={() => void toggleMic()}
                aria-label={busy === 'listening' ? 'Stop recording' : 'Ask with microphone'}
                title={busy === 'listening' ? 'Stop recording' : 'Ask with microphone'}
                className={`p-2 rounded-md border cursor-pointer ${
                  busy === 'listening'
                    ? 'bg-red-600 text-white border-red-600'
                    : 'bg-white text-[#252923] border-black/15 hover:bg-[#f4f2ec]'
                }`}
              >
                {busy === 'listening' ? <MicOff className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
              </button>
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                placeholder="Ask Ecto about this step…"
                aria-label="Ask Ecto a question"
                className="flex-1 min-w-0 px-2.5 py-1.5 text-xs rounded-md border border-black/15 bg-white text-[#252923] focus:outline-none focus:ring-1 focus:ring-[#56764b]"
              />
              <button
                type="submit"
                disabled={!input.trim() || busy !== null}
                aria-label="Send question"
                className="p-2 rounded-md bg-[#56764b] text-white hover:bg-[#47623d] disabled:opacity-40 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </form>
          </motion.section>
        )}
      </AnimatePresence>

      {/* Collapsed floating trigger pill */}
      <button
        type="button"
        data-sherpa-target="sherpa.ecto-toggle"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
        className="inline-flex items-center gap-2 pl-2 pr-3 py-1.5 rounded-full bg-white border border-black/15 shadow-md hover:bg-[#f4f2ec] transition-colors cursor-pointer"
      >
        <EctoAvatar state={effectiveState} size={28} audioLevel={audioLevel} reducedMotion={reducedMotion} />
        <div className="text-left">
          <div className="text-xs font-semibold text-[#252923] leading-tight flex items-center gap-1">
            <span>Ask Ecto</span>
            <MessageSquare className="w-3 h-3 text-[#56764b]" aria-hidden="true" />
          </div>
          <div className="text-[10px] text-neutral-500 leading-tight">{STATE_LABEL[effectiveState]}</div>
        </div>
      </button>
    </div>
  )
}
