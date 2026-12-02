import type { Emotion, LessonStep } from '@sherpa/shared'
import { useEffect, useState } from 'react'
import { Ecto } from '../ecto/Ecto'
import { ectoMood } from '../ecto/ectoMood'
import { useAudioPlayer } from '../ecto/useAudioPlayer'
import { useNarration, type NarrationStatus, type NarrationSource } from '../ecto/useNarration'
import type { TutorPhase } from '../tutor/useTutor'

export interface CaptionBarProps {
  step: LessonStep
  stepNumber: number
  stepCount: number
  voiceOn: boolean
  onToggleVoice: () => void
  /** Changes on step start and on every replay. */
  playKey: string
  tutorPhase: TutorPhase
  feedback: string | null
  hint: { text: string; source: 'live' | 'fallback' | 'lesson' } | null
  onReplay: () => void
  onHint: () => void
  onRestartStep: () => void
  hintLoading: boolean
  stepEmotion?: Emotion
}

function narrationLabel(status: NarrationStatus, source: NarrationSource): string {
  switch (status) {
    case 'off':
      return 'Voice off · captions only'
    case 'loading':
      return 'Preparing narration…'
    case 'paused':
      return 'Narration paused while you ask Ecto'
    case 'unavailable':
      return 'Voice unavailable · captions only'
    default:
      return source === 'cached' ? 'Cached narration' : source === 'live' ? 'Live voice' : 'Offline narration'
  }
}

/**
 * Ecto's dock and the narration captions, kept outside the simulator canvas.
 * Owns the narration audio so its volume meter re-renders only this bar.
 */
export function CaptionBar(props: CaptionBarProps) {
  const { step, voiceOn, playKey, tutorPhase, feedback, hint } = props
  const player = useAudioPlayer()
  const narration = useNarration(player, step, voiceOn, playKey)
  const tutorActive = tutorPhase !== 'idle' && tutorPhase !== 'error'
  // Ecto points while the ghost cursor demonstrates (about 1.5 s per step or replay).
  const [demoDoneKey, setDemoDoneKey] = useState<string | null>(null)
  useEffect(() => {
    const t = window.setTimeout(() => setDemoDoneKey(playKey), 1500)
    return () => window.clearTimeout(t)
  }, [playKey])

  // Pause narration while the learner asks a question, resume cleanly afterwards.
  useEffect(() => {
    if (tutorActive) player.pause()
    else player.resume()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tutorActive])

  const speaking = narration.status === 'playing' && player.state === 'playing'
  const mood = ectoMood({
    lessonStatus: 'in_progress',
    tutor: tutorPhase,
    speaking,
    demonstrating: demoDoneKey !== playKey,
    hasMistake: Boolean(feedback),
    stepEmotion: props.stepEmotion,
  })

  const voiceUnavailable = voiceOn && narration.status === 'unavailable'

  return (
    <section
      aria-label="Narration"
      data-sherpa-reveal="narration"
      className="flex flex-col gap-3 border-t border-[var(--ink)]/10 bg-[var(--surface)] py-3 pl-4 pr-4 sm:flex-row sm:items-center sm:justify-between sm:pr-44"
    >
      <div className="flex min-w-0 flex-1 items-start gap-3">
        <div className="flex w-14 shrink-0 flex-col items-center">
          <Ecto size={48} mood={mood} mouth={speaking ? player.level : 0} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-baseline gap-x-2">
            <span className="text-[11px] font-medium uppercase tracking-wider text-[var(--accent)]">
              Step {props.stepNumber} of {props.stepCount}
            </span>
            <h2 className="text-sm font-semibold text-[var(--ink)]">{step.title}</h2>
          </div>
          <p className="mt-1 max-w-3xl text-sm leading-relaxed text-[var(--ink)]/85">{step.narration}</p>
          {feedback && (
            <p role="alert" className="mt-2 max-w-3xl rounded border border-red-200 bg-red-50 px-2.5 py-1.5 text-xs text-red-800">
              <strong className="font-semibold">Not quite: </strong>
              {feedback}
            </p>
          )}
          {hint && hint.text !== feedback && (
            <p className="mt-2 max-w-3xl rounded border border-[var(--accent)]/40 bg-[var(--sage)]/40 px-2.5 py-1.5 text-xs text-[var(--ink)]">
              <strong className="font-semibold">Hint: </strong>
              {hint.text}
              {hint.source === 'live' && <span className="ml-2 text-[10px] text-[var(--ink)]/75">Live AI hint</span>}
              {hint.source === 'fallback' && <span className="ml-2 text-[10px] text-[var(--ink)]/75">Reviewed hint</span>}
            </p>
          )}
        </div>
      </div>
      <div className="flex shrink-0 flex-col items-start gap-1.5 sm:items-end">
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={props.onRestartStep}
            title="Undo what you did in this step and try it again"
            className="cursor-pointer rounded-md border border-[var(--ink)]/15 bg-[var(--surface)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--paper)]"
          >
            Restart step
          </button>
          <button
            type="button"
            onClick={() => {
              player.unlock()
              props.onReplay()
            }}
            className="cursor-pointer rounded-md border border-[var(--ink)]/15 bg-[var(--surface)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--paper)]"
          >
            Replay
          </button>
          <button
            type="button"
            onClick={props.onHint}
            disabled={props.hintLoading}
            className="cursor-pointer rounded-md border border-[var(--accent)]/40 bg-[var(--sage)]/40 px-3 py-1.5 text-xs font-medium hover:bg-[var(--sage)]/70 disabled:cursor-wait disabled:opacity-60"
          >
            {props.hintLoading ? 'Getting hint…' : 'Hint'}
          </button>
          <button
            type="button"
            aria-pressed={voiceOn && !voiceUnavailable}
            onClick={() => {
              player.unlock()
              props.onToggleVoice()
            }}
            className="cursor-pointer rounded-md border border-[var(--ink)]/15 bg-[var(--surface)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--paper)]"
          >
            {voiceUnavailable ? 'Voice unavailable' : voiceOn ? 'Voice on' : 'Voice off'}
          </button>
        </div>
        <span className="text-[10px] text-[var(--ink)]/75">{narrationLabel(narration.status, narration.source)}</span>
      </div>
    </section>
  )
}
