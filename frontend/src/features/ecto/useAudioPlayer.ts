import { useCallback, useEffect, useMemo, useRef, useState } from 'react'

export type PlayerState = 'idle' | 'loading' | 'playing' | 'paused' | 'ended' | 'error'

interface AudioGraph {
  ctx: AudioContext
  analyser: AnalyserNode
  data: Uint8Array<ArrayBuffer>
}

/**
 * One <audio> element plus a Web Audio analyser so Ecto's mouth can follow
 * the narration volume. Falls back to plain playback (mouth level 0.5 while
 * playing) where Web Audio is unavailable.
 */
export function useAudioPlayer() {
  const audioRef = useRef<HTMLAudioElement | null>(null)
  const graphRef = useRef<AudioGraph | null>(null)
  const objectUrlRef = useRef<string | null>(null)
  const rafRef = useRef<number | null>(null)
  const [state, setState] = useState<PlayerState>('idle')
  const [level, setLevel] = useState(0)

  const getAudio = useCallback(() => {
    if (!audioRef.current) {
      const audio = new Audio()
      audio.preload = 'auto'
      audioRef.current = audio
    }
    return audioRef.current
  }, [])

  const stopMeter = useCallback(() => {
    if (rafRef.current !== null) cancelAnimationFrame(rafRef.current)
    rafRef.current = null
    setLevel(0)
  }, [])

  const startMeter = useCallback(() => {
    const audio = getAudio()
    const AudioCtx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext
    if (!graphRef.current && AudioCtx) {
      try {
        const ctx = new AudioCtx()
        const source = ctx.createMediaElementSource(audio)
        const analyser = ctx.createAnalyser()
        analyser.fftSize = 512
        source.connect(analyser)
        analyser.connect(ctx.destination)
        graphRef.current = { ctx, analyser, data: new Uint8Array(new ArrayBuffer(analyser.fftSize)) }
      } catch {
        graphRef.current = null
      }
    }
    const graph = graphRef.current
    if (graph?.ctx.state === 'suspended') void graph.ctx.resume()
    const tick = () => {
      if (graph) {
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

  /** Plays a URL. Resolves when playback finishes; rejects if it cannot play. */
  const play = useCallback(
    (src: string | Blob) =>
      new Promise<void>((resolve, reject) => {
        const audio = getAudio()
        audio.pause()
        releaseObjectUrl()
        const url = typeof src === 'string' ? src : URL.createObjectURL(src)
        if (typeof src !== 'string') objectUrlRef.current = url
        audio.onended = () => {
          stopMeter()
          setState('ended')
          resolve()
        }
        audio.onerror = () => {
          stopMeter()
          setState('error')
          reject(new Error('Audio could not be played'))
        }
        audio.src = url
        setState('loading')
        audio
          .play()
          .then(() => {
            setState('playing')
            startMeter()
          })
          .catch((error: unknown) => {
            stopMeter()
            setState('error')
            reject(error instanceof Error ? error : new Error('Playback blocked'))
          })
      }),
    [getAudio, startMeter, stopMeter],
  )

  const stop = useCallback(() => {
    const audio = audioRef.current
    if (audio) {
      audio.onended = null
      audio.onerror = null
      audio.pause()
      audio.removeAttribute('src')
      audio.load()
    }
    releaseObjectUrl()
    stopMeter()
    setState('idle')
  }, [stopMeter])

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
    },
    [stop],
  )

  return useMemo(() => ({ state, level, play, stop, pause, resume }), [state, level, play, stop, pause, resume])
}
