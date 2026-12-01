import { motion } from 'motion/react'

export type EctoState =
  | 'idle'
  | 'demonstrating'
  | 'listening'
  | 'thinking'
  | 'speaking'
  | 'waiting'
  | 'success'
  | 'incorrect'

interface EctoAvatarProps {
  state?: EctoState
  size?: number
  audioLevel?: number
  reducedMotion?: boolean
  className?: string
}

const STATE_ACCENT: Record<EctoState, string> = {
  idle: '#56764b',
  demonstrating: '#56764b',
  listening: '#2563eb',
  thinking: '#6b7280',
  speaking: '#56764b',
  waiting: '#56764b',
  success: '#15803d',
  incorrect: '#b91c1c',
}

export function EctoAvatar({
  state = 'idle',
  size = 36,
  audioLevel = 0,
  reducedMotion = false,
  className = '',
}: EctoAvatarProps) {
  const accent = STATE_ACCENT[state]
  const mouthOpen = state === 'speaking' ? 2.2 + Math.min(1, audioLevel) * 4.2 : 0

  return (
    <motion.svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      fill="none"
      aria-hidden="true"
      className={className}
      animate={
        reducedMotion
          ? undefined
          : state === 'demonstrating' || state === 'speaking'
            ? { y: [0, -2, 0] }
            : state === 'success'
              ? { scale: [1, 1.06, 1] }
              : { y: [0, -1, 0] }
      }
      transition={{ duration: 2.4, repeat: Infinity, ease: 'easeInOut' }}
    >
      {/* Subtle halo ring for listening / demonstrating */}
      {(state === 'listening' || state === 'demonstrating') && (
        <circle cx="24" cy="24" r="22" stroke={accent} strokeWidth="1.5" strokeDasharray="3 3" opacity="0.65" />
      )}

      {/* Ghost body */}
      <path
        d="M24 6C15.163 6 8 13.163 8 22V38.5C8 39.8 9.5 40.5 10.5 39.7L14.5 36.5L19 39.8C19.8 40.4 20.9 40.4 21.7 39.8L24 38L26.3 39.8C27.1 40.4 28.2 40.4 29 39.8L33.5 36.5L37.5 39.7C38.5 40.5 40 39.8 40 38.5V22C40 13.163 32.837 6 24 6Z"
        fill="#F4F2EC"
        stroke="#252923"
        strokeWidth="2"
        strokeLinejoin="round"
      />

      {/* Sage inner cheek / visor tint */}
      <ellipse cx="24" cy="23" rx="11" ry="8" fill="#CEDCC5" opacity="0.55" />

      {/* Eyes */}
      {state === 'success' ? (
        <>
          <path d="M17.5 22.5C18.3 20.8 20.3 20.8 21.1 22.5" stroke="#252923" strokeWidth="2" strokeLinecap="round" />
          <path d="M26.9 22.5C27.7 20.8 29.7 20.8 30.5 22.5" stroke="#252923" strokeWidth="2" strokeLinecap="round" />
        </>
      ) : (
        <>
          <circle cx="19.2" cy="21.5" r={state === 'thinking' ? 1.8 : 2.1} fill="#252923" />
          <circle cx="28.8" cy="21.5" r={state === 'thinking' ? 1.8 : 2.1} fill="#252923" />
          {state === 'incorrect' && (
            <>
              <path d="M17 18.2L21 19.4" stroke="#b91c1c" strokeWidth="1.6" strokeLinecap="round" />
              <path d="M31 18.2L27 19.4" stroke="#b91c1c" strokeWidth="1.6" strokeLinecap="round" />
            </>
          )}
        </>
      )}

      {/* Mouth */}
      {state === 'speaking' ? (
        <ellipse cx="24" cy="28" rx="3.4" ry={mouthOpen} fill={accent} />
      ) : state === 'thinking' ? (
        <circle cx="24" cy="28" r="1.6" fill="#252923" opacity="0.65" />
      ) : state === 'incorrect' ? (
        <path d="M20.5 29C22 27.5 26 27.5 27.5 29" stroke="#b91c1c" strokeWidth="1.8" strokeLinecap="round" />
      ) : (
        <path d="M20.5 27.2C22 29.2 26 29.2 27.5 27.2" stroke="#252923" strokeWidth="1.8" strokeLinecap="round" />
      )}
    </motion.svg>
  )
}
