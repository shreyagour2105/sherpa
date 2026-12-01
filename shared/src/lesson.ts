import { z } from 'zod'
import { PredicateSchema } from './predicates'

export const SIMULATOR_IDS = [
  'onshape-sim',
  'github-sim',
  'git-sim',
  'octave-sim',
  'digital-electronics-sim',
  'arduino-sim',
  'linux-sim',
  'python-sim',
  'c-sim',
  'kicad-sim',
  'web-sim',
  'security-sim',
  'blender-sim',
] as const
export const SimulatorIdSchema = z.enum(SIMULATOR_IDS)
export type SimulatorId = z.infer<typeof SimulatorIdSchema>

export const TargetIdSchema = z
  .string()
  .min(1)
  .max(80)
  .regex(/^[a-z][a-z0-9-]*(\.[a-z0-9][a-z0-9-]*)*$/, 'Target ids are dotted kebab-case, e.g. cad.toolbar.sketch')
export type TargetId = z.infer<typeof TargetIdSchema>

const shortText = (max: number) => z.string().trim().min(1).max(max)

export const GHOST_ACTION_TYPES = ['click', 'type', 'select', 'point', 'drag'] as const
export const GhostActionTypeSchema = z.enum(GHOST_ACTION_TYPES)
export type GhostActionType = z.infer<typeof GhostActionTypeSchema>

/** Normalised point inside the target's bounding box (0..1 on each axis). */
export const NormalizedPointSchema = z.object({ x: z.number().min(0).max(1), y: z.number().min(0).max(1) }).strict()
export type NormalizedPoint = z.infer<typeof NormalizedPointSchema>

/**
 * A visual demonstration only. The ghost never performs the learner's
 * action — progression depends solely on verified learner actions.
 */
export const GhostActionSchema = z
  .object({
    type: GhostActionTypeSchema,
    target: TargetIdSchema,
    /** Text shown being typed (type) or option label (select). */
    value: z.string().max(80).optional(),
    /** Drag / point path in target-normalised coordinates. */
    path: z.array(NormalizedPointSchema).min(2).max(16).optional(),
  })
  .strict()
export type GhostAction = z.infer<typeof GhostActionSchema>

export const EMOTIONS = ['neutral', 'encouraging', 'curious', 'celebrating', 'concerned'] as const
export const EmotionSchema = z.enum(EMOTIONS)
export type Emotion = z.infer<typeof EmotionSchema>

export const MistakeRuleSchema = z
  .object({
    /** When this predicate becomes true after a learner action, show the feedback. */
    when: PredicateSchema,
    feedback: shortText(280),
  })
  .strict()
export type MistakeRule = z.infer<typeof MistakeRuleSchema>

export const LessonStepSchema = z
  .object({
    id: z.string().min(1).max(64).regex(/^[a-z0-9][a-z0-9-]*$/),
    title: shortText(80),
    /** Primary control the guide spotlights for this step. */
    target: TargetIdSchema,
    narration: shortText(600),
    ghostAction: GhostActionSchema,
    completion: PredicateSchema,
    hint: shortText(280),
    commonMistake: shortText(280),
    /**
     * Additional targets that are legitimately part of this step. Actions on
     * targets outside `target`, `allowedTargets` and the simulator's neutral
     * targets are reported as incorrect.
     */
    allowedTargets: z.array(TargetIdSchema).max(20).optional(),
    /** Declarative rules that detect specific mistakes and explain them. */
    mistakes: z.array(MistakeRuleSchema).max(8).optional(),
    audioUrl: z
      .string()
      .max(300)
      .regex(/^\/audio\/[a-zA-Z0-9/_-]+\.(mp3|ogg|wav)$/, 'audioUrl must be a same-origin /audio/ asset path')
      .optional(),
    emotion: EmotionSchema.optional(),
    /** Optional repository path context (GitHub simulator). */
    path: z.string().max(200).optional(),
    /** Optional equivalent command-line explanation (Git/GitHub simulators). */
    cliExplanation: z.string().max(400).optional(),
  })
  .strict()
export type LessonStep = z.infer<typeof LessonStepSchema>

export const SourceAttributionSchema = z
  .object({
    title: shortText(160),
    url: z.url({ protocol: /^https$/ }).max(400).optional(),
    author: z.string().max(120).optional(),
    licence: z.string().max(80).optional(),
    /** How Sherpa used the source, e.g. "Concepts paraphrased; no text copied". */
    usage: shortText(240),
    retrievedAt: z.iso.date().optional(),
  })
  .strict()
export type SourceAttribution = z.infer<typeof SourceAttributionSchema>

export const RepositorySnapshotSchema = z
  .object({
    owner: z.string().regex(/^[a-zA-Z0-9-]{1,39}$/),
    name: z.string().regex(/^[a-zA-Z0-9._-]{1,100}$/),
    ref: z.string().max(100),
    snapshotFile: z.string().regex(/^[a-z0-9-]+\.json$/),
  })
  .strict()
export type RepositorySnapshot = z.infer<typeof RepositorySnapshotSchema>

export const DIFFICULTIES = ['beginner', 'intermediate', 'advanced'] as const

export const LessonSchema = z
  .object({
    schemaVersion: z.literal(1),
    id: z.string().min(1).max(64).regex(/^[a-z0-9][a-z0-9-]*$/),
    tool: SimulatorIdSchema,
    title: shortText(120),
    description: shortText(600),
    difficulty: z.enum(DIFFICULTIES),
    /** Estimated duration in minutes. */
    estimatedDuration: z.number().int().min(1).max(120),
    sources: z.array(SourceAttributionSchema).min(1).max(10),
    steps: z.array(LessonStepSchema).min(1).max(30),
    snapshot: RepositorySnapshotSchema.optional(),
  })
  .strict()
  .superRefine((lesson, ctx) => {
    const seen = new Set<string>()
    lesson.steps.forEach((step, index) => {
      if (seen.has(step.id)) {
        ctx.addIssue({ code: 'custom', message: `Duplicate step id "${step.id}"`, path: ['steps', index, 'id'] })
      }
      seen.add(step.id)
    })
  })
export type Lesson = z.infer<typeof LessonSchema>

/** Local progress persisted in the browser (localStorage). */
export const LessonProgressSchema = z
  .object({
    lessonId: z.string().max(64),
    stepIndex: z.number().int().min(0),
    completedStepIds: z.array(z.string().max(64)).max(30),
    status: z.enum(['in_progress', 'completed']),
    updatedAt: z.iso.datetime(),
    completedAt: z.iso.datetime().optional(),
  })
  .strict()
export type LessonProgress = z.infer<typeof LessonProgressSchema>
