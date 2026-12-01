import type { LessonStep } from '@sherpa/shared'
import { useEffect, useState } from 'react'
import { synthesizeSpeech } from '../../services/api'
import { liveVoiceConfigured } from '../../services/health'
import type { useAudioPlayer } from './useAudioPlayer'

export type NarrationStatus = 'off' | 'loading' | 'playing' | 'paused' | 'done' | 'unavailable'
export type NarrationSource = 'cached' | 'live' | 'fallback' | null

type Player = ReturnType<typeof useAudioPlayer>

/** TTS results kept for this page session so replays never call ElevenLabs twice. */
const ttsCache = new Map<string, { blob: Blob; source: 'live' | 'fallback' }>()

interface Result {
  key: string
  status: Exclude<NarrationStatus, 'off'>
  source: NarrationSource
}

/**
 * Speaks the current step: pre-generated `audioUrl` first (served by the
 * backend, works offline), then live TTS, then captions only. Never blocks
 * the lesson; the caption bar always shows the text.
 */
export function useNarration(player: Player, step: LessonStep | null, enabled: boolean, playKey: string) {
  const [result, setResult] = useState<Result | null>(null)

  useEffect(() => {
    if (!enabled || !step) {
      player.stop()
      return
    }
    let cancelled = false
    const controller = new AbortController()
    const set = (status: Result['status'], source: NarrationSource) => {
      if (!cancelled) setResult({ key: playKey, status, source })
    }

    const run = async () => {
      set('loading', null)
      if (step.audioUrl) {
        try {
          await player.play(step.audioUrl, {
            onPlaying: () => set('playing', 'cached'),
          })
          set('done', 'cached')
          return
        } catch {
          if (cancelled) return
        }
      }
      try {
        let audio = ttsCache.get(step.narration)
        if (!audio && !(await liveVoiceConfigured())) {
          set('unavailable', null)
          return
        }
        if (!audio) {
          audio = await synthesizeSpeech(step.narration, controller.signal)
          ttsCache.set(step.narration, audio)
        }
        if (cancelled) return
        await player.play(audio.blob, {
          onPlaying: () => set('playing', audio!.source),
        })
        set('done', audio.source)
      } catch {
        set('unavailable', null)
      }
    }
    void run()

    return () => {
      cancelled = true
      controller.abort()
      player.stop()
    }
    // player is memoised; re-run only when the step, toggle or replay key changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [enabled, step?.id, step?.narration, step?.audioUrl, playKey])

  const current = result && result.key === playKey ? result : null
  let status: NarrationStatus = !enabled ? 'off' : (current?.status ?? 'loading')
  if (enabled && status === 'playing' && player.state === 'paused') status = 'paused'
  return { status, source: enabled ? (current?.source ?? null) : null }
}
