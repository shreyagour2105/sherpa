import type { Emotion } from '@sherpa/shared'
import { motion, useReducedMotion } from 'motion/react'

export interface EctoProps {
  emotion?: Emotion
  /** Animates the mouth while narration is playing. */
  talking?: boolean
  size?: number
  className?: string
  /** Decorative by default; pass a label when Ecto is the only content. */
  title?: string
}

const BODY = '#FFFFFF'
const INK = '#252923'
const SAGE = '#CEDCC5'
const FOREST = '#56764B'

/** Eye and mouth shapes per emotion, drawn in a 64×72 box. */
function Face({ emotion, talking }: { emotion: Emotion; talking: boolean }) {
  const eyes = (() => {
    switch (emotion) {
      case 'celebrating':
        return (
          <g stroke={INK} strokeWidth={2.4} strokeLinecap="round" fill="none">
            <path d="M20 31 q4 -5 8 0" />
            <path d="M36 31 q4 -5 8 0" />
          </g>
        )
      case 'concerned':
        return (
          <g fill={INK}>
            <ellipse cx={24} cy={31} rx={2.6} ry={3.2} />
            <ellipse cx={40} cy={31} rx={2.6} ry={3.2} />
            <path d="M19 24.5 l8 2" stroke={INK} strokeWidth={1.8} strokeLinecap="round" />
            <path d="M45 24.5 l-8 2" stroke={INK} strokeWidth={1.8} strokeLinecap="round" />
          </g>
        )
      case 'curious':
        return (
          <g fill={INK}>
            <ellipse cx={24} cy={31} rx={2.6} ry={3.4} />
            <ellipse cx={40} cy={30} rx={3.2} ry={4} />
            <path d="M36 23.5 q4 -2.5 8 0" stroke={INK} strokeWidth={1.8} strokeLinecap="round" fill="none" />
          </g>
        )
      default:
        return (
          <g fill={INK}>
            <ellipse cx={24} cy={31} rx={2.6} ry={3.4} />
            <ellipse cx={40} cy={31} rx={2.6} ry={3.4} />
          </g>
        )
    }
  })()

  const mouthPath =
    emotion === 'concerned'
      ? 'M27 42 q5 -3 10 0'
      : emotion === 'curious'
        ? 'M30 41.5 h5'
        : emotion === 'celebrating' || emotion === 'encouraging'
          ? 'M26 39.5 q6 6 12 0'
          : 'M27.5 40 q4.5 3.5 9 0'

  return (
    <g>
      {eyes}
      {(emotion === 'encouraging' || emotion === 'celebrating') && (
        <g fill={SAGE}>
          <ellipse cx={17} cy={38} rx={3.2} ry={2} />
          <ellipse cx={47} cy={38} rx={3.2} ry={2} />
        </g>
      )}
      {talking ? (
        <motion.ellipse
          cx={32}
          cy={41}
          rx={3.4}
          fill={INK}
          initial={{ ry: 1 }}
          animate={{ ry: [1, 3.2, 1.4, 2.8, 1] }}
          transition={{ duration: 0.7, repeat: Infinity, ease: 'easeInOut' }}
        />
      ) : (
        <path d={mouthPath} stroke={INK} strokeWidth={2} strokeLinecap="round" fill="none" />
      )}
    </g>
  )
}

/**
 * Ecto — Sherpa's original ghost guide. A single SVG with a few emotion
 * states; the mouth follows `talking` rather than lip-sync visemes.
 */
export function Ecto({ emotion = 'neutral', talking = false, size = 64, className, title }: EctoProps) {
  const reduceMotion = useReducedMotion()
  const decorative = !title

  return (
    <motion.svg
      viewBox="0 0 64 72"
      width={size}
      height={(size * 72) / 64}
      className={className}
      role={decorative ? undefined : 'img'}
      aria-hidden={decorative ? true : undefined}
      aria-label={title}
      animate={reduceMotion ? undefined : { y: [0, -3, 0] }}
      transition={{ duration: 3.2, repeat: Infinity, ease: 'easeInOut' }}
      data-emotion={emotion}
    >
      {/* soft ground shadow */}
      <ellipse cx={32} cy={69} rx={14} ry={2.2} fill={INK} opacity={0.08} />
      {/* body: rounded dome with a scalloped hem */}
      <path
        d="M32 4 C15.5 4 7 16.5 7 32 V58 q0 4 3.6 2.4 L16 58 q3 -1.4 5.6 0.6 L27 62.5 q2.6 1.8 5 0 l5.4 -3.9 q2.6 -2 5.6 -0.6 l5.4 2.4 Q57 62 57 58 V32 C57 16.5 48.5 4 32 4 Z"
        fill={BODY}
        stroke={INK}
        strokeWidth={2.2}
        strokeLinejoin="round"
      />
      {/* sage scarf — the Sherpa mark */}
      <path d="M11.5 46 q20.5 7 41 0 l0 5.2 q-20.5 7 -41 0 Z" fill={SAGE} stroke={INK} strokeWidth={1.6} strokeLinejoin="round" />
      <path d="M43 50 l3.5 9 l4.5 -2.4 l-3.2 -8" fill={FOREST} stroke={INK} strokeWidth={1.4} strokeLinejoin="round" />
      <Face emotion={emotion} talking={talking} />
    </motion.svg>
  )
}
