import { ArrowLeft, ArrowRight, X } from 'lucide-react'
import { motion } from 'motion/react'
import { useEffect, useState } from 'react'
import type { ScreenRect } from '../../simulators/cad/CadViewport'
import { EctoAvatar } from '../ecto/EctoAvatar'
import { setOnboardingCompleted } from './onboardingStorage'

interface OnboardingStep {
  id: string
  target: string
  title: string
  body: string
}

const STEPS: OnboardingStep[] = [
  {
    id: 'toolbar',
    target: 'cad.toolbar.sketch',
    title: 'CAD Toolbar',
    body: 'Start sketches, draw shapes, extrude solids, and round edges from this toolbar.',
  },
  {
    id: 'viewport',
    target: 'cad.viewport',
    title: 'Interactive 3D Viewport',
    body: 'Your 3D part lives here. Click reference planes, draw sketches, and select edges directly in 3D.',
  },
  {
    id: 'camera',
    target: 'cad.toolbar.reset-view',
    title: 'Orbit, Pan & Zoom',
    body: 'Drag to orbit, right-drag to pan, and scroll to zoom. Use Reset view anytime to recenter.',
  },
  {
    id: 'lesson-nav',
    target: 'sherpa.lesson-nav',
    title: 'Lesson Steps',
    body: 'Track all 9 steps here. Completed steps can be revisited anytime without losing your model.',
  },
  {
    id: 'ecto',
    target: 'sherpa.ecto-toggle',
    title: 'Ask Ecto Anytime',
    body: 'Stuck on a step or curious why something happened? Open Ecto to ask by text or voice.',
  },
]

interface OnboardingTourProps {
  open: boolean
  reducedMotion: boolean
  onClose: () => void
}

export function OnboardingTour({ open, reducedMotion, onClose }: OnboardingTourProps) {
  const [stepIdx, setStepIdx] = useState(0)
  const [rect, setRect] = useState<ScreenRect | null>(null)

  const step = STEPS[stepIdx]

  useEffect(() => {
    if (!open) return
    const update = () => {
      const el = document.querySelector(`[data-sherpa-target="${CSS.escape(step.target)}"]`)
      if (el) {
        const r = el.getBoundingClientRect()
        setRect({ left: r.left, top: r.top, width: r.width, height: r.height })
      } else {
        setRect(null)
      }
    }
    update()
    window.addEventListener('resize', update)
    return () => window.removeEventListener('resize', update)
  }, [open, step.target])

  if (!open) return null

  const finish = () => {
    setOnboardingCompleted(true)
    setStepIdx(0)
    onClose()
  }

  // Position speech bubble near the highlighted element without overflowing viewport
  const bubbleTop = rect ? Math.min(window.innerHeight - 210, Math.max(16, rect.top + rect.height + 12)) : 96
  const bubbleLeft = rect ? Math.min(window.innerWidth - 340, Math.max(16, rect.left)) : 24

  return (
    <div className="fixed inset-0 z-50 pointer-events-none" role="dialog" aria-label="Workspace onboarding tour">
      {rect && (
        <div
          className="absolute rounded-lg border-2 border-[#56764b] shadow-[0_0_0_9999px_rgba(37,41,35,0.28)] transition-all duration-200"
          style={{
            left: rect.left - 4,
            top: rect.top - 4,
            width: rect.width + 8,
            height: rect.height + 8,
          }}
        />
      )}

      <motion.div
        initial={reducedMotion ? undefined : { opacity: 0, y: 6 }}
        animate={{ opacity: 1, y: 0 }}
        className="pointer-events-auto absolute w-80 bg-white border border-black/15 rounded-xl shadow-xl p-3.5 space-y-3"
        style={{ top: bubbleTop, left: bubbleLeft }}
      >
        <div className="flex items-start justify-between gap-2">
          <div className="flex items-center gap-2">
            <EctoAvatar state="demonstrating" size={28} reducedMotion={reducedMotion} />
            <div>
              <div className="text-[11px] font-medium text-[#56764b]">
                Welcome tour · {stepIdx + 1} of {STEPS.length}
              </div>
              <h2 className="text-sm font-semibold text-[#252923]">{step.title}</h2>
            </div>
          </div>
          <button
            type="button"
            onClick={finish}
            aria-label="Skip onboarding"
            className="p-1 rounded text-neutral-500 hover:text-[#252923] hover:bg-[#f4f2ec] cursor-pointer"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        </div>

        <p className="text-xs text-neutral-700 leading-relaxed">{step.body}</p>

        <div className="flex items-center justify-between pt-1">
          <button
            type="button"
            onClick={finish}
            className="text-xs text-neutral-500 hover:text-[#252923] cursor-pointer"
          >
            Skip
          </button>

          <div className="flex items-center gap-1.5">
            {stepIdx > 0 && (
              <button
                type="button"
                onClick={() => setStepIdx((i) => Math.max(0, i - 1))}
                className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium rounded border border-black/15 bg-white hover:bg-[#f4f2ec] cursor-pointer"
              >
                <ArrowLeft className="w-3 h-3" aria-hidden="true" />
                <span>Back</span>
              </button>
            )}
            <button
              type="button"
              onClick={() => {
                if (stepIdx >= STEPS.length - 1) finish()
                else setStepIdx((i) => i + 1)
              }}
              className="inline-flex items-center gap-1 px-3 py-1 text-xs font-medium rounded bg-[#56764b] text-white hover:bg-[#47623d] cursor-pointer"
            >
              <span>{stepIdx >= STEPS.length - 1 ? 'Start learning' : 'Next'}</span>
              {stepIdx < STEPS.length - 1 && <ArrowRight className="w-3 h-3" aria-hidden="true" />}
            </button>
          </div>
        </div>
      </motion.div>
    </div>
  )
}
