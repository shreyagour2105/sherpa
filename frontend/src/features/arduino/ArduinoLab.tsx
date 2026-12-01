import { ARDUINO_TARGET_IDS, type ArduinoAction, type ArduinoMode } from '@sherpa/shared'
import { useState } from 'react'
import { ArduinoSimulator } from '../../simulators/arduino/ArduinoSimulator'
import { applyArduinoAction, createInitialArduinoState } from '../../simulators/arduino/arduinoAdapter'
import { ARDUINO_PROJECTS, type ArduinoProject } from './arduinoProjects'

const MODE_TARGET: Record<ArduinoMode, string> = {
  blink: ARDUINO_TARGET_IDS.exampleBlink,
  button: ARDUINO_TARGET_IDS.exampleButton,
  analog: ARDUINO_TARGET_IDS.exampleAnalog,
  pwm: ARDUINO_TARGET_IDS.examplePwm,
  traffic: ARDUINO_TARGET_IDS.exampleTraffic,
}

/**
 * Free-play lab shown on the Arduino course page. It shares the same simulator
 * and adapter as the guided lessons, so what learners practise here matches the
 * steps they see in a lesson.
 */
export function ArduinoLab() {
  const [state, setState] = useState(createInitialArduinoState)
  const [activeProject, setActiveProject] = useState<ArduinoProject['id'] | null>(null)

  const onAction = (action: ArduinoAction) => {
    setState((previous) => applyArduinoAction(previous, action))
  }

  const openProject = (project: ArduinoProject) => {
    setActiveProject(project.id)
    setState((previous) =>
      applyArduinoAction(previous, {
        type: 'select_example',
        target: MODE_TARGET[project.mode],
        example: project.mode,
      }),
    )
  }

  return (
    <section aria-labelledby="arduino-lab" className="mt-12">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h2 id="arduino-lab" className="font-serif text-2xl">
            Interactive lab
          </h2>
          <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[#252923]/75">
            A deterministic Arduino Uno simulator: choose a sketch, upload it, step loop() and read the Serial Monitor.
            Nothing is connected to real hardware.
          </p>
        </div>
        <span className="rounded bg-[#CEDCC5] px-2 py-1 text-xs font-medium text-[#252923]">Free play</span>
      </div>

      <h3 className="mt-6 font-serif text-xl">Mini projects</h3>
      <p className="mt-1 text-sm text-[#252923]/75">Open a brief, then practise it in the lab below.</p>
      <div className="mt-4 grid gap-3 md:grid-cols-3" aria-label="Mini projects">
        {ARDUINO_PROJECTS.map((project, index) => {
          const active = activeProject === project.id
          return (
            <article
              key={project.id}
              className={[
                'flex flex-col rounded-lg border bg-white p-4 transition-colors',
                active ? 'border-[#56764B] ring-2 ring-[#56764B]/25' : 'border-[#252923]/15',
              ].join(' ')}
            >
              <p className="text-xs font-semibold uppercase tracking-wider text-[#3f5a37]">Mini project {index + 1}</p>
              <h3 className="mt-1 font-medium text-[#252923]">{project.title}</h3>
              <p className="mt-1 flex-1 text-sm leading-relaxed text-[#252923]/75">{project.summary}</p>
              <p className="mt-2 text-xs text-[#252923]/70">
                Skills: {project.skills.join(' · ')}
              </p>
              <button
                type="button"
                aria-pressed={active}
                onClick={() => openProject(project)}
                className="mt-3 cursor-pointer rounded-md border border-[#252923]/20 px-3 py-1.5 text-sm font-medium hover:bg-[#F4F2EC]"
              >
                {active ? 'Project open in lab' : 'Open in lab'}
              </button>
              <details className="mt-2 text-xs text-[#252923]/80">
                <summary className="cursor-pointer font-medium">Project brief</summary>
                <p className="mt-2 font-medium text-[#252923]">Goal</p>
                <p>{project.goal}</p>
                <p className="mt-2 font-medium text-[#252923]">Steps</p>
                <ol className="mt-1 list-decimal space-y-1 pl-4">
                  {project.steps.map((step) => (
                    <li key={step}>{step}</li>
                  ))}
                </ol>
                <p className="mt-2 font-medium text-[#252923]">Checkpoints</p>
                <ul className="mt-1 list-disc space-y-1 pl-4">
                  {project.checkpoints.map((checkpoint) => (
                    <li key={checkpoint}>{checkpoint}</li>
                  ))}
                </ul>
              </details>
            </article>
          )
        })}
      </div>

      {activeProject && (
        <p className="mt-3 rounded border border-[#56764B]/30 bg-[#CEDCC5]/30 px-3 py-2 text-sm text-[#252923]" role="status">
          Lab loaded with the {ARDUINO_PROJECTS.find((project) => project.id === activeProject)?.title} project. Upload the
          sketch, then work through its checkpoint list.
        </p>
      )}

      <div className="mt-4 min-h-[620px]">
        <ArduinoSimulator state={state} onAction={onAction} onResetAll={() => setState(createInitialArduinoState())} resetLabel="Reset lab" />
      </div>
    </section>
  )
}
