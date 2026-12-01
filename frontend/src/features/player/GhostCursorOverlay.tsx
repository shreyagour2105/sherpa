import type { GhostAction } from '@sherpa/shared'
import { motion } from 'motion/react'
import { useEffect, useState } from 'react'
import type { ScreenRect } from '../../simulators/cad/CadViewport'

interface GhostCursorOverlayProps {
  active: boolean
  ghostAction: GhostAction | null
  demoVersion: number
  sceneTargets: Record<string, ScreenRect>
  reducedMotion: boolean
}

function resolveTargetRect(target: string, sceneTargets: Record<string, ScreenRect>): ScreenRect | null {
  const el = document.querySelector(`[data-sherpa-target="${CSS.escape(target)}"]`)
  if (el) {
    const r = el.getBoundingClientRect()
    if (r.width > 0 && r.height > 0) {
      return { left: r.left, top: r.top, width: r.width, height: r.height }
    }
  }
  return sceneTargets[target] ?? null
}

/**
 * Non-blocking animated ghost cursor and spotlight mask.
 * Visually demonstrates the target control (click, type, select, drag)
 * without ever intercepting pointer events or performing the learner's task.
 */
export function GhostCursorOverlay({
  active,
  ghostAction,
  demoVersion,
  sceneTargets,
  reducedMotion,
}: GhostCursorOverlayProps) {
  const [rect, setRect] = useState<ScreenRect | null>(null)

  useEffect(() => {
    if (!active || !ghostAction) return
    let rafId = 0
    const scheduleUpdate = () => {
      cancelAnimationFrame(rafId)
      rafId = requestAnimationFrame(() => {
        setRect(resolveTargetRect(ghostAction.target, sceneTargets))
      })
    }
    scheduleUpdate()

    const observer = new ResizeObserver(scheduleUpdate)
    observer.observe(document.body)
    window.addEventListener('resize', scheduleUpdate)
    window.addEventListener('scroll', scheduleUpdate, true)
    return () => {
      cancelAnimationFrame(rafId)
      observer.disconnect()
      window.removeEventListener('resize', scheduleUpdate)
      window.removeEventListener('scroll', scheduleUpdate, true)
    }
  }, [active, ghostAction, sceneTargets, demoVersion])

  if (!active || !ghostAction || !rect) return null

  const targetX = rect.left + rect.width * 0.5
  const targetY = rect.top + rect.height * 0.5
  const isDrag = ghostAction.type === 'drag'

  return (
    <div className="pointer-events-none fixed inset-0 z-30 overflow-hidden" aria-hidden="true">
      {/* Subtle spotlight ring around the target control */}
      <motion.div
        key={`spot-${ghostAction.target}-${demoVersion}`}
        data-sherpa-ghost-target={ghostAction.target}
        initial={reducedMotion ? undefined : { opacity: 0.35, scale: 0.96 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ duration: 0.25 }}
        className="absolute rounded-md border-2 border-[#56764b] bg-[#56764b]/8 shadow-[0_0_0_2px_rgba(86,118,75,0.18)]"
        style={{
          left: rect.left - 4,
          top: rect.top - 4,
          width: rect.width + 8,
          height: rect.height + 8,
        }}
      />

      {/* Animated ghost pointer */}
      <motion.div
        initial={false}
        animate={
          reducedMotion
            ? { x: targetX, y: targetY }
            : isDrag
              ? { x: [targetX - 36, targetX + 36, targetX], y: [targetY - 22, targetY + 22, targetY] }
              : { x: targetX, y: targetY }
        }
        transition={
          reducedMotion
            ? { duration: 0 }
            : isDrag
              ? { duration: 1.8, repeat: Infinity, repeatDelay: 1.5, ease: 'easeInOut' }
              : { type: 'spring', stiffness: 260, damping: 24 }
        }
        className="absolute top-0 left-0 -translate-x-1 -translate-y-1 flex items-start gap-1.5"
      >
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" className="drop-shadow-sm">
          <path
            d="M4 3L19 10.5L12.5 13L10 19.5L4 3Z"
            fill="#56764b"
            stroke="#ffffff"
            strokeWidth="1.8"
            strokeLinejoin="round"
          />
        </svg>

        {ghostAction.type === 'type' && ghostAction.value && (
          <span className="mt-2 px-2 py-0.5 text-[11px] font-medium rounded bg-[#252923] text-white shadow">
            Type {ghostAction.value}
          </span>
        )}
      </motion.div>
    </div>
  )
}
