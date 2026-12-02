import { z } from 'zod'

export const AuthProviderSchema = z.enum(['google', 'email', 'guest'])
export type AuthProvider = z.infer<typeof AuthProviderSchema>

export const AuthUserSchema = z
  .object({
    id: z.string().min(1).max(128),
    email: z.string().email().max(320).nullable(),
    name: z.string().max(120).nullable(),
    avatarUrl: z.string().url().max(500).nullable(),
    provider: AuthProviderSchema,
  })
  .strict()
export type AuthUser = z.infer<typeof AuthUserSchema>

export const AuthSessionResponseSchema = z
  .object({
    authenticated: z.boolean(),
    guest: z.boolean(),
    user: AuthUserSchema.nullable(),
    supabaseConfig: z
      .object({
        url: z.string().url().max(300),
        anonKey: z.string().min(10).max(500),
      })
      .strict()
      .optional(),
    supabaseDiagnostic: z
      .object({
        status: z.enum(['configured', 'missing', 'invalid_url', 'invalid_public_key', 'project_mismatch']),
        keyKind: z.enum(['legacy_anon', 'publishable']).optional(),
      })
      .strict(),
  })
  .strict()
export type AuthSessionResponse = z.infer<typeof AuthSessionResponseSchema>

export const ProgressItemKindSchema = z.enum(['lesson', 'lab', 'project', 'assessment', 'practice'])
export type ProgressItemKind = z.infer<typeof ProgressItemKindSchema>

export const ProgressRecordSchema = z
  .object({
    itemId: z.string().trim().min(1).max(80),
    kind: ProgressItemKindSchema,
    xp: z.number().int().min(0).max(500),
    completedAt: z.iso.datetime(),
  })
  .strict()
export type ProgressRecord = z.infer<typeof ProgressRecordSchema>

export const AccountProgressSyncRequestSchema = z
  .object({
    events: z.array(ProgressRecordSchema).max(200),
  })
  .strict()
export type AccountProgressSyncRequest = z.infer<typeof AccountProgressSyncRequestSchema>

export const AccountProgressResponseSchema = z
  .object({
    userId: z.string().min(1).max(128),
    totalXp: z.number().int().min(0),
    records: z.array(ProgressRecordSchema),
  })
  .strict()
export type AccountProgressResponse = z.infer<typeof AccountProgressResponseSchema>
