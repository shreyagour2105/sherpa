import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

export type PlayerState = 'idle' | 'loading' | 'buffering' | 'playing' | 'paused' | 'ended' | 'error'

interface AudioGraph {
  ctx: AudioContext
  analyser: AnalyserNode
  data: Uint8Array<ArrayBuffer>
}

export class PlaybackBlockedError extends Error {
  constructor(message = 'Autoplay blocked by browser. Click Retry voice to listen.') {
    super(message)
    this.name = 'PlaybackBlockedError'
  }
}

export interface PlayOptions {
  onBuffering?: () => void
  onPlaying?: () => void
}

/**
 * One <audio> element plus a Web Audio analyser so Ecto's mouth can follow
 * the narration volume. Uses actual browser media events and always resolves
 * pending promises when playback is stopped or superseded.
 */
export function useAudioPlayer() {
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const graphRef = useRef<AudioGraph | null>(null)
  const objectUrlRef = useRef<string | null>(null)
  const rafRef = useRef<number | null>(null)
  const settleRef = useRef<(() => void) | null>(null)
  const listenersRef = useRef<(() => void) | null>(null)
  const [state, setState] = useState<PlayerState>('idle')
  const [level, setLevel] = useState(0)
  const [volume, setVolumeState] = useState(1)
  const [playbackRate, setPlaybackRateState] = useState(1)
  const volumeRef = useRef(1)
  const rateRef = useRef(1)

  const getAudio = useCallback(() => {
    if (!audioRef.current) {
      const audio = new Audio()
      audio.preload = 'auto'
      audio.volume = volumeRef.current
      audio.playbackRate = rateRef.current
      audioRef.current = audio
    }
    return audioRef.current
  }, [])

  const stopMeter = useCallback(() => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current)
    rafRef.current = null
    setLevel(0)
  }, [])

  /** Call synchronously inside a user gesture (click/submit) to unlock Safari/Chrome audio & WebAudio. */
  const unlock = useCallback(() => {
    getAudio()
    const AudioCtx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (AudioCtx && graphRef.current?.ctx.state === 'suspended') {
      void graphRef.current.ctx.resume().catch(() => undefined)
    }
  }, [getAudio])

  const startMeter = useCallback(() => {
    const audio = getAudio()
    const AudioCtx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!graphRef.current && AudioCtx) {
      try {
        const ctx = new AudioCtx()
        // Connecting createMediaElementSource to a suspended AudioContext mutes <audio> in Safari/WebKit.
        if (ctx.state === 'running') {
          const source = ctx.createMediaElementSource(audio)
          const analyser = ctx.createAnalyser()
          analyser.fftSize = 512
          source.connect(analyser)
          analyser.connect(ctx.destination)
          graphRef.current = { ctx, analyser, data: new Uint8Array(new ArrayBuffer(analyser.fftSize)) }
        } else {
          void ctx.resume().catch(() => undefined)
          void ctx.close().catch(() => undefined)
        }
      } catch {
        graphRef.current = null
      }
    }
    const graph = graphRef.current
    if (graph?.ctx.state === 'suspended') void graph.ctx.resume().catch(() => undefined)
    const tick = () => {
      if (graph && graph.ctx.state === 'running') {
        graph.analyser.getByteTimeDomainData(graph.data)
        let sum = 0
        for (const v of graph.data) {
          const centred = (v - 128) / 128
          sum += centred * centred
        }
        setLevel(Math.min(1, Math.sqrt(sum / graph.data.length) * 5))
      } else {
        setLevel(0.5)
      }
      rafRef.current = requestAnimationFrame(tick)
    }
    if (rafRef.current === null) rafRef.current = requestAnimationFrame(tick)
  }, [getAudio])

  const releaseObjectUrl = () => {
    if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current)
    objectUrlRef.current = null
  }

  const detachListeners = () => {
    listenersRef.current?.()
    listenersRef.current = null
  }

  const settlePending = () => {
    const fn = settleRef.current
    settleRef.current = null
    fn?.()
  }

  const setVolume = useCallback((next: number) => {
    const clamped = Math.max(0, Math.min(1, next))
    volumeRef.current = clamped
    setVolumeState(clamped)
    if (audioRef.current) audioRef.current.volume = clamped
  }, [])

  const setPlaybackRate = useCallback((next: number) => {
    const clamped = Math.max(0.5, Math.min(2, next))
    rateRef.current = clamped
    setPlaybackRateState(clamped)
    if (audioRef.current) audioRef.current.playbackRate = clamped
  }, [])

  const stop = useCallback(() => {
    detachListeners()
    settlePending()
    const audio = audioRef.current
    if (audio) {
      audio.pause()
      audio.removeAttribute('src')
      audio.load()
    }
    releaseObjectUrl()
    stopMeter()
    setState('idle')
  }, [stopMeter])

  /** Plays a URL or Blob. Resolves when playback finishes or is stopped; rejects on decode/autoplay error. */
  const play = useCallback(
    (src: string | Blob, options?: PlayOptions) =>
      new Promise<void>((resolve, reject) => {
        // Prevent overlapping speech and resolve any prior pending playback promise.
        detachListeners()
        settlePending()

        const audio = getAudio()
        audio.pause()
        releaseObjectUrl()
        audio.volume = volumeRef.current
        audio.playbackRate = rateRef.current

        const url = typeof src === 'string' ? src : URL.createObjectURL(src)
        if (typeof src !== 'string') objectUrlRef.current = url

        let settled = false
        const cleanup = () => {
          detachListeners()
          if (settleRef.current === resolveStop) settleRef.current = null
        }
        const resolveStop = () => {
          if (settled) return
          settled = true
          cleanup()
          resolve()
        }
        settleRef.current = resolveStop

        const onPlaying = () => {
          if (settled) return
          setState('playing')
          startMeter()
          options?.onPlaying?.()
        }
        const onWaiting = () => {
          if (settled) return
          setState('buffering')
          options?.onBuffering?.()
        }
        const onEnded = () => {
          if (settled) return
          settled = true
          cleanup()
          stopMeter()
          releaseObjectUrl()
          setState('ended')
          resolve()
        }
        const onError = () => {
          if (settled || !audio.getAttribute('src')) return
          settled = true
          cleanup()
          stopMeter()
          releaseObjectUrl()
          setState('error')
          reject(new Error('Audio could not be decoded or played'))
        }

        audio.addEventListener('playing', onPlaying)
        audio.addEventListener('waiting', onWaiting)
        audio.addEventListener('stalled', onWaiting)
        audio.addEventListener('ended', onEnded)
        audio.addEventListener('error', onError)
        listenersRef.current = () => {
          audio.removeEventListener('playing', onPlaying)
          audio.removeEventListener('waiting', onWaiting)
          audio.removeEventListener('stalled', onWaiting)
          audio.removeEventListener('ended', onEnded)
          audio.removeEventListener('error', onError)
        }

        audio.src = url
        setState('loading')
        options?.onBuffering?.()

        const playPromise = audio.play()
        if (playPromise && typeof playPromise.catch === 'function') {
          playPromise.catch((error: unknown) => {
            if (settled) return
            settled = true
            cleanup()
            stopMeter()
            releaseObjectUrl()
            setState('error')
            if (error instanceof DOMException && (error.name === 'NotAllowedError' || error.name === 'AbortError')) {
              reject(new PlaybackBlockedError('Autoplay blocked by browser. Click Retry voice to listen.'))
              return
            }
            reject(error instanceof Error ? error : new Error('Playback blocked'))
          })
        }
      }),
    [getAudio, startMeter, stopMeter],
  )

  const pause = useCallback(() => {
    if (audioRef.current && !audioRef.current.paused) {
      audioRef.current.pause()
      stopMeter()
      setState('paused')
    }
  }, [stopMeter])

  const resume = useCallback(() => {
    const audio = audioRef.current
    if (audio && audio.paused && audio.src) {
      void audio.play().then(() => {
        setState('playing')
        startMeter()
      })
    }
  }, [startMeter])

  useEffect(
    () => () => {
      stop()
      void graphRef.current?.ctx.close()
      graphRef.current = null
    },
    [stop],
  )

  return useMemo(
    () => ({ state, level, volume, playbackRate, setVolume, setPlaybackRate, unlock, play, stop, pause, resume }),
    [state, level, volume, playbackRate, setVolume, setPlaybackRate, unlock, play, stop, pause, resume],
  )
}
