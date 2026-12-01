import type { TutorContext } from '@sherpa/shared'

/** One reviewed starter per practice simulator; each has an offline FAQ answer. */
export const STARTER: Partial<Record<TutorContext['simulator'], string>> = {
  'git-sim': 'Why do I stage before committing?',
  'linux-sim': 'What does this command do?',
  'octave-sim': 'When do I need the dot in .* ?',
  'python-sim': 'What does this error mean?',
  'c-sim': 'How do I read this compiler error?',
  'arduino-sim': 'What is the difference between setup and loop?',
  'kicad-sim': 'What is a footprint?',
  'web-sim': 'How do HTML, CSS and JavaScript fit together?',
  'security-sim': 'Could this attack happen on a real site?',
  'blender-sim': 'What is a modifier?',
}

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
  } else if (ctx.simulator === 'github-sim') {
    out.push('Why should I create a Git branch?')
  } else if (ctx.simulator === 'digital-electronics-sim') {
    // Niharika's starters for the Digital Electronics course.
    const step = `${ctx.stepId} ${ctx.stepTitle}`.toLowerCase()
    if (/half-adder|carry|sum/.test(step)) out.push('How does a Half-Adder compute Sum and Carry?')
    if (/truth-table|table/.test(step)) out.push('How many rows does a truth table have?')
    if (/nand|nor|xor/.test(step)) out.push('What is the difference between OR and XOR?')
    if (/and|or|not/.test(step)) out.push('When does an AND gate output 1?')
  } else if (ctx.simulator === 'arduino-sim') {
    const step = `${ctx.stepId} ${ctx.stepTitle}`.toLowerCase()
    if (/setup|loop|blink/.test(step)) out.push('Why does setup() run only once?')
    if (/button|input/.test(step)) out.push('Why does a button need a pull-up resistor?')
    if (/analogue|analog|serial|sensor/.test(step)) out.push('What does analogRead() actually measure?')
    if (/pwm|brightness|duty/.test(step)) out.push('How does PWM dim an LED?')
    if (/traffic|state/.test(step)) out.push('How does a state machine remember the next step?')
  } else if (ctx.simulator === 'git-sim') {
    out.push('Why should I create a Git branch?')
  } else if (STARTER[ctx.simulator]) {
    out.push(STARTER[ctx.simulator]!)
  }

  out.push(ctx.lessonStatus === 'completed' ? 'What should I learn next?' : 'What should I do next?')
  return [...new Set(out)].slice(0, 3)
}
