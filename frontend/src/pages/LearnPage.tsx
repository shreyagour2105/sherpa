import type { ArduinoAction, DeAction } from '@sherpa/shared'
import { Link, useParams } from 'react-router-dom'
import { SiteFooter, SiteHeader } from '../components/SiteHeader'
import { findLesson } from '../features/lessons/lessonRegistry'
import { CadLessonPlayer } from '../features/workspace/CadLessonPlayer'
import { LessonPlayer } from '../features/workspace/LessonPlayer'
import { ArduinoSimulator } from '../simulators/arduino/ArduinoSimulator'
import { arduinoAdapter, type ArduinoState } from '../simulators/arduino/arduinoAdapter'
import { deAdapter, type DeState } from '../simulators/digital-electronics/deAdapter'
import { DigitalElectronicsSimulator } from '../simulators/digital-electronics/DigitalElectronicsSimulator'

function NotPlayable({ title, body }: { title: string; body: string }) {
  return (
    <div className="flex min-h-screen flex-col bg-[#F4F2EC] text-[#252923]">
      <SiteHeader />
      <main className="mx-auto w-full max-w-2xl flex-1 px-6 py-20">
        <h1 className="font-serif text-4xl tracking-tight">{title}</h1>
        <p className="mt-4 leading-relaxed text-[#252923]/80">{body}</p>
        <div className="mt-8 flex gap-3">
          <Link to="/courses" className="rounded-md bg-[#252923] px-4 py-2.5 font-medium text-[#F4F2EC] hover:bg-[#3a3f37]">
            Explore courses
          </Link>
          <Link to="/generate" className="rounded-md border border-[#252923]/20 px-4 py-2.5 font-medium hover:bg-white">
            Generate a lesson
          </Link>
        </div>
      </main>
      <SiteFooter />
    </div>
  )
}

export function LearnPage() {
  const { lessonId } = useParams()
  const found = findLesson(lessonId)

  if (found.kind === 'missing') {
    return (
      <NotPlayable
        title="This lesson isn’t available"
        body="It may have been a generated lesson from another browser tab, or the link is wrong. Generated lessons are kept only in the tab that created them."
      />
    )
  }
  if (found.lesson.tool === 'onshape-sim') {
    // key: a fresh engine per lesson
    return (
      <CadLessonPlayer
        key={found.lesson.id}
        lesson={found.lesson}
        generated={found.kind === 'generated' ? { source: found.source, model: found.model } : undefined}
      />
    )
  }

  if (found.lesson.tool === 'digital-electronics-sim') {
    return (
      <LessonPlayer<DeState, DeAction>
        key={found.lesson.id}
        lesson={found.lesson}
        adapter={deAdapter}
        generated={found.kind === 'generated' ? { source: found.source, model: found.model } : undefined}
        renderSimulator={({ state, onAction, onResetAll, highlightedTarget }) => (
          <DigitalElectronicsSimulator
            state={state}
            onAction={onAction}
            onResetAll={onResetAll}
            highlightedTarget={highlightedTarget}
          />
        )}
        getCompletionSummary={(lesson, state) =>
          state.mode === 'half-adder'
            ? `Lesson complete — Half-Adder verified (${state.testedCombinations.length}/4 combinations tested).`
            : `Lesson complete — ${lesson.title} (${state.gateType} gate).`
        }
        completionNote="Keep experimenting with the switches above, or return to the Digital Electronics course page for the 15-question quiz."
        resetDialogBody="Your circuit state and progress in this lesson will be cleared and you’ll start again from step 1."
      />
    )
  }

  if (found.lesson.tool === 'arduino-sim') {
    return (
      <LessonPlayer<ArduinoState, ArduinoAction>
        key={found.lesson.id}
        lesson={found.lesson}
        adapter={arduinoAdapter}
        generated={found.kind === 'generated' ? { source: found.source, model: found.model } : undefined}
        renderSimulator={({ state, onAction, onResetAll, highlightedTarget }) => (
          <ArduinoSimulator
            state={state}
            onAction={onAction}
            onResetAll={onResetAll}
            highlightedTarget={highlightedTarget}
          />
        )}
        getCompletionSummary={(lesson, state) =>
          `Lesson complete — ${lesson.title} (${state.loopCount} loop() iteration${state.loopCount === 1 ? '' : 's'} run).`
        }
        completionNote="Keep experimenting with the example sketches and inputs above, or return to the Arduino course page for the mini projects and the 15-question assessment."
        resetDialogBody="Your board state and progress in this lesson will be cleared and you’ll start again from step 1."
      />
    )
  }

  return <NotPlayable title={found.lesson.title} body="This lesson needs a simulator that isn’t ready yet, so it can’t be played." />
}
