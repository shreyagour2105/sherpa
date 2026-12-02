import type { GhostAction, NormalizedPoint } from '@sherpa/shared'
import { AnimatePresence, motion, useReducedMotion } from 'motion/react'
import { useEffect, useState } from 'react'
import { BUBBLE_HEIGHT, BUBBLE_WIDTH, placeBubble } from './placement'
import { measureTargets, useRevealRects, useTargetRect, type TargetRect } from './useTargetRect'

export interface GhostOverlayProps {
  /** Target to spotlight and demonstrate on; null hides the overlay. */
  targetId: string | null
  /** Demonstration to perform. Visual only — it never triggers the action. */
  action?: GhostAction | null
  /** Increment to replay the demonstration (e.g. the "Show me" button). */
  replayKey?: number
  /** Show subtle target outline during demonstration. */
  spotlight?: boolean
  /** Short contextual line shown beside (never over) the target. */
  bubble?: string | null
  /** Other controls this step needs; the bubble avoids covering them too. */
  avoidTargetIds?: readonly string[]
  /** Overrides the cursor's small action label, e.g. "right-drag like this". */
  actionLabel?: string | null
  /** Auto-dismiss delay in ms (default 2500). */
  dismissMs?: number
}

interface Point {
  x: number
  y: number
}

const SPOT_PADDING = 6
const DEFAULT_DISMISS_MS = 2500
const CENTER: NormalizedPoint = { x: 0.5, y: 0.5 }

function pointIn(rect: TargetRect, p: NormalizedPoint): Point {
  return { x: rect.x + rect.width * p.x, y: rect.y + rect.height * p.y }
}

/**
 * Spotlight + ghost cursor layer. Everything is `pointer-events: none` and
 * `aria-hidden`: the ghost shows where and how, auto-dismisses after 2.5 s
 * or immediately on learner interaction, and never blocks or dims the workspace.
 */
export function GhostOverlay({
  targetId,
  action,
  replayKey = 0,
  spotlight = true,
  bubble,
  avoidTargetIds = [],
  actionLabel,
  dismissMs = DEFAULT_DISMISS_MS,
}: GhostOverlayProps) {
  const rect = useTargetRect(targetId)
  const reveal = useRevealRects(spotlight && rect !== null)
  const [lastPoint, setLastPoint] = useState<Point | null>(null)
  const demoKey = targetId ? `${targetId}:${replayKey}:${actionLabel ?? ''}` : null
  const [dismissedKey, setDismissedKey] = useState<string | null>(null)
  const demo = action && action.target === targetId ? action : null

  useEffect(() => {
    if (!demoKey) return
    const mountedAt = Date.now()
    const dismiss = () => setDismissedKey(demoKey)
    const onPointerDown = (ev: PointerEvent) => {
      if (Date.now() - mountedAt < 80) return
      if (actionLabel && ev.target instanceof Element && !ev.target.closest(`[data-sherpa-target="${targetId}"]`)) {
        return
      }
      dismiss()
    }
    const timer = window.setTimeout(dismiss, dismissMs)
    window.addEventListener('pointerdown', onPointerDown, true)
    window.addEventListener('keydown', dismiss, true)
    return () => {
      window.clearTimeout(timer)
      window.removeEventListener('pointerdown', onPointerDown, true)
      window.removeEventListener('keydown', dismiss, true)
    }
  }, [demoKey, dismissMs, actionLabel, targetId])

  const visible = Boolean(targetId && rect && dismissedKey !== demoKey)

  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-40" data-testid="ghost-overlay">
      <AnimatePresence>
        {visible && spotlight && rect && <Spotlight key="spotlight" rect={rect} reveal={reveal} />}
        {visible && bubble && rect && (
          <SpeechBubble key={`bubble:${demoKey}`} rect={rect} text={bubble} avoid={measureTargets(avoidTargetIds)} />
        )}
      </AnimatePresence>
      {visible && rect && targetId && (
        <GhostCursor
          key={demoKey}
          rect={rect}
          action={demo}
          label={actionLabel ?? null}
          from={lastPoint}
          onRest={setLastPoint}
        />
      )}
    </div>
  )
}

function SpeechBubble({ rect, text, avoid }: { rect: TargetRect; text: string; avoid: TargetRect[] }) {
  const viewport = { width: window.innerWidth, height: window.innerHeight }
  const spot = placeBubble(rect, avoid, viewport)
  return (
    <motion.div
      className="pointer-events-none absolute flex items-center rounded-lg bg-[#252923] px-3 py-2 text-xs leading-snug text-[#F4F2EC] shadow-lg"
      style={{ left: spot.x, top: spot.y, width: BUBBLE_WIDTH, minHeight: BUBBLE_HEIGHT }}
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.18, delay: 0.25 }}
      data-testid="ghost-bubble"
    >
      <span>
        <span className="font-semibold text-[#CEDCC5]">Ecto · </span>
        {text}
      </span>
    </motion.div>
  )
}

function Spotlight({ rect, reveal }: { rect: TargetRect; reveal: TargetRect[] }) {
  const hole = {
    x: rect.x - SPOT_PADDING,
    y: rect.y - SPOT_PADDING,
    width: Math.max(1, rect.width + SPOT_PADDING * 2),
    height: Math.max(1, rect.height + SPOT_PADDING * 2),
  }
  const tween = { duration: 0.2, ease: 'easeOut' } as const

  return (
    <motion.svg
      className="pointer-events-none absolute inset-0 h-full w-full"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={{ duration: 0.2 }}
    >
      <defs>
        <mask id="sherpa-spotlight-mask">
          <rect width="100%" height="100%" fill="white" />
          <motion.rect rx={8} fill="black" initial={false} animate={hole} transition={tween} />
          {reveal.map((r, i) => (
            <rect key={i} x={r.x} y={r.y} width={Math.max(1, r.width)} height={Math.max(1, r.height)} fill="black" data-testid="ghost-reveal" />
          ))}
        </mask>
      </defs>
      <motion.rect
        rx={8}
        fill="none"
        stroke="rgb(86 118 75 / 0.28)"
        strokeWidth={6}
        initial={false}
        animate={hole}
        transition={tween}
      />
      <motion.rect
        rx={8}
        fill="none"
        stroke="#56764B"
        strokeWidth={2}
        initial={false}
        animate={hole}
        transition={tween}
        data-testid="ghost-spotlight"
      />
    </motion.svg>
  )
}

interface GhostCursorProps {
  rect: TargetRect
  action: GhostAction | null
  label: string | null
  from: Point | null
  onRest: (p: Point) => void
}

function GhostCursor({ rect, action, label, from, onRest }: GhostCursorProps) {
  const reduceMotion = useReducedMotion()
  const [done, setDone] = useState(false)

  // Keyframes are fixed at mount (one demonstration per key); afterwards the
  // cursor rests on the live target position so layout shifts don't strand it.
  const [plan] = useState(() => {
    const path = action?.path && action.path.length >= 2 ? action.path : null
    const stops = (path ?? [CENTER]).map((p) => pointIn(rect, p))
    const start = from ?? { x: stops[0].x + 120, y: stops[0].y + 90 }
    return { start, stops }
  })

  const restPoint = pointIn(rect, action?.path?.at(-1) ?? CENTER)
  const travel = reduceMotion ? 0 : 0.55
  const pathTime = reduceMotion ? 0 : 0.35 * (plan.stops.length - 1)
  const total = travel + pathTime
  const xs = [plan.start.x, ...plan.stops.map((p) => p.x)]
  const ys = [plan.start.y, ...plan.stops.map((p) => p.y)]
  const times = xs.map((_, i) => (i === 0 ? 0 : total === 0 ? 1 : (travel + (pathTime * (i - 1)) / Math.max(1, plan.stops.length - 1)) / total))

  const type = action?.type ?? 'point'
  const showPress = type === 'click' || type === 'select' || type === 'drag'
  const bubble = label ??
    (type === 'type' && action?.value
      ? `types “${action.value}”`
      : type === 'select' && action?.value
        ? `selects “${action.value}”`
        : type === 'drag'
          ? 'drag like this'
          : null)

  return (
    <motion.div
      className="absolute left-0 top-0"
      data-testid="ghost-cursor"
      data-ghost-action={type}
      data-ghost-state={done ? 'rest' : 'moving'}
      initial={{ x: plan.start.x, y: plan.start.y, opacity: 0 }}
      animate={
        done
          ? { x: restPoint.x, y: restPoint.y, opacity: 1 }
          : { x: xs, y: ys, opacity: xs.map((_, i) => (i === 0 ? 0 : 1)) }
      }
      transition={
        done
          ? { type: 'spring', stiffness: 300, damping: 30 }
          : { duration: total || 0.01, times, ease: [0.22, 1, 0.36, 1] }
      }
      onAnimationComplete={() => {
        if (!done) {
          setDone(true)
          onRest(restPoint)
        }
      }}
    >
      {showPress && !reduceMotion && (
        <motion.span
          className="absolute -left-4 -top-4 h-8 w-8 rounded-full border-2 border-[#56764B]"
          initial={{ scale: 0.3, opacity: 0 }}
          animate={{ scale: [0.3, 1.4], opacity: [0.9, 0] }}
          transition={{ delay: total, duration: 0.6, repeat: 2, repeatDelay: 0.5 }}
        />
      )}
      <motion.svg
        width={22}
        height={26}
        viewBox="0 0 22 26"
        className="drop-shadow-[0_2px_4px_rgba(37,41,35,0.25)]"
        animate={showPress && !reduceMotion ? { scale: [1, 1, 0.82, 1] } : undefined}
        transition={{ delay: total, duration: 0.35, times: [0, 0.2, 0.55, 1], repeat: 2, repeatDelay: 0.75 }}
        style={{ transformOrigin: '2px 2px' }}
      >
        <path
          d="M2 2 L2 21 L7.2 16.4 L10.6 24 L14 22.5 L10.7 15 L18 15 Z"
          fill="rgb(255 255 255 / 0.82)"
          stroke="#252923"
          strokeWidth={1.6}
          strokeLinejoin="round"
        />
      </motion.svg>
      {bubble && (
        <span className="absolute left-5 top-5 whitespace-nowrap rounded-full bg-[#3F5A36] px-2 py-0.5 text-[10px] font-medium tracking-wide text-white">
          {bubble}
        </span>
      )}
    </motion.div>
  )
}
