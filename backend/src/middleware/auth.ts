import type { AuthUser } from '@sherpa/shared'
import type { NextFunction, Request, RequestHandler, Response } from 'express'
import { createRemoteJWKSet, decodeProtectedHeader, jwtVerify, type JWTPayload } from 'jose'
import type { ServerConfig } from '../config'
import { sendError } from '../validation/http'

export interface AuthenticatedRequest extends Request {
  user?: AuthUser
  accessToken?: string
  authError?: string
}

const jwksCache = new Map<string, ReturnType<typeof createRemoteJWKSet>>()

function getJwks(supabaseUrl: string) {
  const base = supabaseUrl.replace(/\/+$/, '')
  const jwksUrl = `${base}/auth/v1/.well-known/jwks.json`
  let cached = jwksCache.get(jwksUrl)
  if (!cached) {
    cached = createRemoteJWKSet(new URL(jwksUrl))
    jwksCache.set(jwksUrl, cached)
  }
  return cached
}

function extractUser(payload: JWTPayload): AuthUser | undefined {
  const sub = typeof payload.sub === 'string' ? payload.sub.trim() : ''
  if (!sub) return undefined

  const userMeta =
    payload.user_metadata && typeof payload.user_metadata === 'object'
      ? (payload.user_metadata as Record<string, unknown>)
      : {}
  const appMeta =
    payload.app_metadata && typeof payload.app_metadata === 'object'
      ? (payload.app_metadata as Record<string, unknown>)
      : {}

  const email = typeof payload.email === 'string' && payload.email.trim() ? payload.email.trim() : undefined
  const name =
    typeof userMeta.full_name === 'string' && userMeta.full_name.trim()
      ? userMeta.full_name.trim()
      : typeof userMeta.name === 'string' && userMeta.name.trim()
        ? userMeta.name.trim()
        : undefined
  const avatarUrl =
    typeof userMeta.avatar_url === 'string' && /^https?:\/\//.test(userMeta.avatar_url)
      ? userMeta.avatar_url
      : undefined
  const rawProvider = typeof appMeta.provider === 'string' ? appMeta.provider.trim().toLowerCase() : ''
  const provider: AuthUser['provider'] = rawProvider === 'google' ? 'google' : 'email'

  return {
    id: sub,
    email: email ?? null,
    name: name ?? null,
    avatarUrl: avatarUrl ?? null,
    provider,
  }
}

function extractUserResponse(value: unknown): AuthUser | undefined {
  if (!value || typeof value !== 'object') return undefined
  const record = value as Record<string, unknown>
  const id = typeof record.id === 'string' ? record.id.trim() : ''
  if (!id) return undefined
  const userMetadata = record.user_metadata && typeof record.user_metadata === 'object'
    ? (record.user_metadata as Record<string, unknown>)
    : {}
  const appMetadata = record.app_metadata && typeof record.app_metadata === 'object'
    ? (record.app_metadata as Record<string, unknown>)
    : {}
  const rawProvider = typeof appMetadata.provider === 'string' ? appMetadata.provider.toLowerCase() : ''
  return {
    id,
    email: typeof record.email === 'string' ? record.email : null,
    name:
      typeof userMetadata.full_name === 'string'
        ? userMetadata.full_name
        : typeof userMetadata.name === 'string'
          ? userMetadata.name
          : null,
    avatarUrl:
      typeof userMetadata.avatar_url === 'string' && /^https?:\/\//.test(userMetadata.avatar_url)
        ? userMetadata.avatar_url
        : null,
    provider: rawProvider === 'google' ? 'google' : 'email',
  }
}

async function verifyWithSupabaseAuth(token: string, config: ServerConfig): Promise<AuthUser> {
  if (!config.supabase.url || !config.supabase.anonKey) {
    throw new Error('Supabase Auth verification is not configured.')
  }
  const response = await fetch(`${config.supabase.url.replace(/\/+$/, '')}/auth/v1/user`, {
    headers: {
      apikey: config.supabase.anonKey,
      Authorization: `Bearer ${token}`,
    },
    signal: AbortSignal.timeout(5_000),
  })
  if (!response.ok) throw new Error('Supabase Auth rejected the access token.')
  const user = extractUserResponse(await response.json())
  if (!user) throw new Error('Supabase Auth returned an invalid user.')
  return user
}

export async function verifySupabaseToken(token: string, config: ServerConfig): Promise<AuthUser> {
  const issuer = config.supabase.url ? `${config.supabase.url.replace(/\/+$/, '')}/auth/v1` : undefined
  const header = decodeProtectedHeader(token)
  const isSymmetric = typeof header.alg === 'string' && header.alg.startsWith('HS')

  if (isSymmetric && config.supabase.jwtSecret) {
    const key = new TextEncoder().encode(config.supabase.jwtSecret)
    const { payload } = await jwtVerify(token, key, {
      ...(issuer ? { issuer } : {}),
      audience: 'authenticated',
    })
    const user = extractUser(payload)
    if (!user) throw new Error('Token missing subject claim.')
    return user
  }

  if (config.supabase.url && !isSymmetric) {
    const jwks = getJwks(config.supabase.url)
    const { payload } = await jwtVerify(token, jwks, {
      ...(issuer ? { issuer } : {}),
      audience: 'authenticated',
    })
    const user = extractUser(payload)
    if (!user) throw new Error('Token missing subject claim.')
    return user
  }

  // Legacy HS256 projects do not expose their symmetric signing secret through JWKS.
  // If the secret is intentionally absent, ask this exact Supabase project to validate
  // the bearer token. The public key is only the apikey header, never a signing secret.
  if (isSymmetric && config.supabase.url && config.supabase.anonKey) {
    return verifyWithSupabaseAuth(token, config)
  }

  if (config.supabase.jwtSecret) {
    const key = new TextEncoder().encode(config.supabase.jwtSecret)
    const { payload } = await jwtVerify(token, key, {
      ...(issuer ? { issuer } : {}),
      audience: 'authenticated',
    })
    const user = extractUser(payload)
    if (!user) throw new Error('Token missing subject claim.')
    return user
  }

  throw new Error('Authentication verification is not configured.')
}

export function attachAuth(config: ServerConfig): RequestHandler {
  return async (req: Request, _res: Response, next: NextFunction) => {
    const authReq = req as AuthenticatedRequest
    const header = req.header('authorization')
    if (!header) return next()

    const match = /^Bearer\s+(.+)$/i.exec(header.trim())
    if (!match || !match[1]) {
      authReq.authError = 'Authorization header must use Bearer token format.'
      return next()
    }

    const token = match[1].trim()
    try {
      authReq.user = await verifySupabaseToken(token, config)
      authReq.accessToken = token
    } catch {
      authReq.authError = 'Invalid or expired authentication token.'
    }
    return next()
  }
}

export const requireAuth: RequestHandler = (req: Request, res: Response, next: NextFunction) => {
  const authReq = req as AuthenticatedRequest
  if (!authReq.user) {
    sendError(res, 'UNAUTHORIZED', authReq.authError ?? 'Authentication required.')
    return
  }
  next()
}

export function requireOwnership(paramName = 'userId'): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    const authReq = req as AuthenticatedRequest
    if (!authReq.user) {
      sendError(res, 'UNAUTHORIZED', authReq.authError ?? 'Authentication required.')
      return
    }
    const targetId = req.params[paramName]
    if (!targetId || targetId !== authReq.user.id) {
      sendError(res, 'FORBIDDEN', 'You do not have permission to access this resource.')
      return
    }
    next()
  }
}
