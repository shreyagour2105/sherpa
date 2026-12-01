import { SimulatorIdSchema } from '@sherpa/shared'
import { z } from 'zod'

/**
 * Backend-owned content schemas (Member 1: content & source attribution).
 * Deliberately NOT in @sherpa/shared — nothing else depends on them yet.
 */

export const SourceRecordSchema = z
  .object({
    sourceId: z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/),
    title: z.string().min(1).max(160),
    author: z.string().min(1).max(120),
    url: z.url({ protocol: /^https$/ }),
    licence: z.string().min(1).max(80),
    /** `verified` only after a human checked the specific page or edition. */
    licenceStatus: z.enum(['verified', 'unverified', 'reference-only']),
    licenceEvidenceUrl: z.url().optional(),
    checkedOn: z.iso.date().optional(),
    attribution: z.string().max(400),
    /** reference-only = consulted for accuracy, no text copied. */
    usage: z.enum(['reference-only', 'adapted', 'quoted', 'link-only']),
    modifications: z.string().max(400),
    usedBy: z.array(z.string()).default([]),
    notes: z.string().max(600).optional(),
    repositoryUrl: z.url({ protocol: /^https$/ }).optional(),
    filePath: z.string().max(200).optional(),
    revision: z.string().max(80).optional(),
    checksum: z.string().max(128).optional(),
    importedAt: z.iso.date().optional(),
  })
  .strict()
export type SourceRecord = z.infer<typeof SourceRecordSchema>
export const SourceRegistrySchema = z.object({ version: z.string(), sources: z.array(SourceRecordSchema) }).strict()

export const CourseSchema = z
  .object({
    id: z.string().regex(/^[a-z0-9][a-z0-9-]{0,63}$/),
    title: z.string().min(1).max(120),
    category: z.string().min(1).max(60),
    /** Must be honest: only `available` courses have a playable reviewed lesson. */
    status: z.enum(['available', 'in_development', 'upcoming']),
    simulator: SimulatorIdSchema.optional(),
    lessonIds: z.array(z.string()).default([]),
    summary: z.string().min(1).max(400),
    resources: z.array(z.object({ title: z.string(), url: z.url({ protocol: /^https$/ }), sourceId: z.string().optional() }).strict()).max(6).default([]),
  })
  .strict()
export type Course = z.infer<typeof CourseSchema>
export const CatalogueSchema = z.object({ version: z.string(), courses: z.array(CourseSchema).max(24) }).strict()

/** Reviewed tutor answers: instant replies to common questions and the offline fallback. */
export const FaqEntrySchema = z
  .object({
    id: z.string(),
    simulators: z.array(SimulatorIdSchema).min(1),
    /** Each inner array is a synonym group; every group must match for the entry to fire. */
    keywordGroups: z.array(z.array(z.string().min(2)).min(1)).min(1).max(4),
    answer: z.string().min(1).max(600),
    suggestedTarget: z.string().max(80).optional(),
  })
  .strict()
export type FaqEntry = z.infer<typeof FaqEntrySchema>
export const FaqSchema = z.object({ version: z.string(), entries: z.array(FaqEntrySchema) }).strict()

/** Written by scripts/pregenerate-audio.ts. key = `${lessonId}/${stepId}`. */
export const AudioManifestSchema = z
  .object({
    version: z.literal(1),
    voiceId: z.string(),
    model: z.string(),
    clips: z.record(z.string(), z.object({ file: z.string(), textHash: z.string(), bytes: z.number() }).strict()),
  })
  .strict()
export type AudioManifest = z.infer<typeof AudioManifestSchema>
