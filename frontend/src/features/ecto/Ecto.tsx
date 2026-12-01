import { motion, useReducedMotion } from 'motion/react'

/** Ecto's visible states. Ecto is the face of the ghost cursor, not a separate assistant. */
export type EctoMood = 'idle' | 'talking' | 'pointing' | 'listening' | 'thinking' | 'success' | 'confused'

export interface EctoProps {
  mood?: EctoMood
  /** 0..1 mouth opening, driven by narration audio volume while talking. */
  mouth?: number
  size?: number
  className?: string
  /** Decorative by default; pass a label when Ecto is the only content. */
  title?: string
}

const INK = '#252923'
const SAGE = '#CEDCC5'
const FOREST = '#56764B'

function Eyes({ mood }: { mood: EctoMood }) {
  if (mood === 'success') {
    return (
      <g stroke={INK} strokeWidth={2.4} strokeLinecap="round" fill="none">
        <path d="M20 31 q4 -5 8 0" />
        <path d="M36 31 q4 -5 8 0" />
      </g>
    )
  }
  if (mood === 'confused') {
    return (
      <g fill={INK}>
        <ellipse cx={24} cy={31} rx={2.6} ry={3.2} />
        <ellipse cx={40} cy={31} rx={2.6} ry={3.2} />
        <path d="M19 24.5 l8 2 M45 24.5 l-8 2" stroke={INK} strokeWidth={1.8} strokeLinecap="round" />
      </g>
    )
  }
  if (mood === 'thinking') {
    // looking up and to the side
    return (
      <g fill={INK}>
        <ellipse cx={26} cy={29} rx={2.6} ry={3.2} />
        <ellipse cx={42} cy={29} rx={2.6} ry={3.2} />
      </g>
    )
  }
  return (
    <g fill={INK}>
      <ellipse cx={24} cy={31} rx={2.6} ry={3.4} />
      <ellipse cx={40} cy={31} rx={2.6} ry={3.4} />
    </g>
  )
}

function Mouth({ mood, mouth }: { mood: EctoMood; mouth: number }) {
  if (mood === 'talking') {
    const open = Math.max(0.8, Math.min(1, mouth) * 4.2)
    return <ellipse cx={32} cy={41} rx={3.4} ry={open} fill={INK} data-testid="ecto-mouth" />
  }
  const d =
    mood === 'confused'
      ? 'M27 42 q5 -3 10 0'
      : mood === 'thinking'
        ? 'M30 41.5 h5'
        : mood === 'listening'
          ? 'M29 40.5 q3 2 6 0'
          : mood === 'success'
            ? 'M26 39.5 q6 6 12 0'
            : 'M27.5 40 q4.5 3.5 9 0'
  return <path d={d} stroke={INK} strokeWidth={2} strokeLinecap="round" fill="none" />
}

/**
 * Ecto — Sherpa's original ghost guide, drawn as one lightweight SVG.
 * No phoneme lip-sync: the mouth simply follows audio volume.
 */
export function Ecto({ mood = 'idle', mouth = 0, size = 64, className, title }: EctoProps) {
  const reduceMotion = useReducedMotion()
  const decorative = !title

  return (
    <motion.svg
      viewBox="-6 0 76 72"
      width={size}
      height={(size * 72) / 76}
      className={className}
      role={decorative ? undefined : 'img'}
      aria-hidden={decorative ? true : undefined}
      aria-label={title}
      animate={reduceMotion ? undefined : { y: mood === 'success' ? [0, -6, 0] : [0, -2.5, 0] }}
      transition={{ duration: mood === 'success' ? 0.8 : 3.2, repeat: Infinity, ease: 'easeInOut' }}
      data-mood={mood}
    >
      <ellipse cx={32} cy={69} rx={14} ry={2.2} fill={INK} opacity={0.08} />
      <path
        d="M32 4 C15.5 4 7 16.5 7 32 V58 q0 4 3.6 2.4 L16 58 q3 -1.4 5.6 0.6 L27 62.5 q2.6 1.8 5 0 l5.4 -3.9 q2.6 -2 5.6 -0.6 l5.4 2.4 Q57 62 57 58 V32 C57 16.5 48.5 4 32 4 Z"
        fill="#FFFFFF"
        stroke={INK}
        strokeWidth={2.2}
        strokeLinejoin="round"
      />
      {/* pointing hand: a short arm reaching right, toward the cursor */}
      {mood === 'pointing' && (
        <path d="M56 38 q7 -1 11 -4" stroke={INK} strokeWidth={2.2} strokeLinecap="round" fill="none" />
      )}
      <path d="M11.5 46 q20.5 7 41 0 l0 5.2 q-20.5 7 -41 0 Z" fill={SAGE} stroke={INK} strokeWidth={1.6} strokeLinejoin="round" />
      <path d="M43 50 l3.5 9 l4.5 -2.4 l-3.2 -8" fill={FOREST} stroke={INK} strokeWidth={1.4} strokeLinejoin="round" />
      {(mood === 'success' || mood === 'talking') && (
        <g fill={SAGE}>
          <ellipse cx={17} cy={38} rx={3.2} ry={2} />
          <ellipse cx={47} cy={38} rx={3.2} ry={2} />
        </g>
      )}
      <Eyes mood={mood} />
      <Mouth mood={mood} mouth={mouth} />
      {mood === 'listening' && (
        <g stroke={FOREST} strokeWidth={1.8} strokeLinecap="round" fill="none">
          <path d="M-1 26 q-3 6 0 12" />
          <path d="M-4.5 22 q-4.5 10 0 20" opacity={0.6} />
        </g>
      )}
      {mood === 'thinking' && (
        <g fill={FOREST}>
          {[0, 1, 2].map((i) => (
            <motion.circle
              key={i}
              cx={52 + i * 5}
              cy={10 - i * 2}
              r={1.6 + i * 0.4}
              animate={reduceMotion ? undefined : { opacity: [0.25, 1, 0.25] }}
              transition={{ duration: 1.2, repeat: Infinity, delay: i * 0.2 }}
            />
          ))}
        </g>
      )}
    </motion.svg>
  )
}
