import type { TutorContext } from '@sherpa/shared'

/** Contextual starters: they depend on the simulator, the step and the learner's last mistake. */
export function suggestedQuestions(ctx: TutorContext): string[] {
  const out: string[] = []
  if (ctx.lastValidationFailure || ctx.incorrectAttempts > 0) out.push('Why is my action incorrect?')

  if (ctx.simulator === 'onshape-sim') {
    const step = `${ctx.stepId} ${ctx.stepTitle}`.toLowerCase()
    if (/rectangle|dimension/.test(step)) out.push('Why do I need to dimension this sketch?')
    if (/sketch|plane/.test(step)) out.push('Why does a part start as a flat sketch?')
    if (/extrude/.test(step)) out.push('What is the difference between extrude and fillet?')
    if (/orbit|pan|zoom|view|camera/.test(step)) out.push('How do I get back to the default view?')
  } else if (ctx.simulator === 'github-sim' || ctx.simulator === 'git-sim') {
    out.push('Why should I create a Git branch?')
  }

  out.push(ctx.lessonStatus === 'completed' ? 'What should I learn next?' : 'What should I do next?')
  return [...new Set(out)].slice(0, 3)
}
