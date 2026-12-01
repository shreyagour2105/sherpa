import { z } from 'zod'
import { PrimitiveSchema } from './predicates'
import { SimulatorIdSchema } from './lesson'
import { ASSESSMENT_MODES } from './assessment'

/**
 * Compact, bounded snapshot of the learner's situation sent to the tutor.
 * Built by the lesson engine; never contains scene objects or raw DOM.
 * The backend must treat every string here as untrusted learner data.
 */
export const TutorContextSchema = z
  .object({
    lessonId: z.string().max(64),
    lessonTitle: z.string().max(120),
    simulator: SimulatorIdSchema,
    stepId: z.string().max(64),
    stepIndex: z.number().int().min(0),
    stepCount: z.number().int().min(1),
    stepTitle: z.string().max(80),
    stepNarration: z.string().max(600),
    stepHint: z.string().max(280),
    commonMistake: z.string().max(280),
    lessonStatus: z.enum(['in_progress', 'completed']),
    /** Allowlisted simulator fields (max 40 entries). */
    simulatorState: z
      .record(z.string().max(64), PrimitiveSchema)
      .refine((record) => Object.keys(record).length <= 40, 'simulatorState is limited to 40 fields'),
    lastAction: z
      .object({ type: z.string().max(48), target: z.string().max(80), ok: z.boolean(), message: z.string().max(280).optional() })
      .strict()
      .nullable(),
    lastValidationFailure: z.string().max(280).nullable(),
    incorrectAttempts: z.number().int().min(0).max(1000),
    /** Present in challenge labs and final projects: Ecto explains controls and errors only. */
    assessmentMode: z.enum(ASSESSMENT_MODES).optional(),
  })
  .strict()
export type TutorContext = z.infer<typeof TutorContextSchema>
