import type { AiFallbackCategory, ApiError, ErrorCode } from '@sherpa/shared'
import type { NextFunction, Request, RequestHandler, Response } from 'express'
import type { ZodType } from 'zod'

const RETRYABLE: ReadonlySet<ErrorCode> = new Set(['RATE_LIMITED', 'UPSTREAM_UNAVAILABLE', 'UPSTREAM_TIMEOUT'])

const STATUS: Record<ErrorCode, number> = {
  BAD_REQUEST: 400,
  UNAUTHORIZED: 401,
  FORBIDDEN: 403,
  VALIDATION_FAILED: 422,
  PAYLOAD_TOO_LARGE: 413,
  RATE_LIMITED: 429,
  NOT_FOUND: 404,
  NOT_IMPLEMENTED: 501,
  UPSTREAM_UNAVAILABLE: 503,
  UPSTREAM_TIMEOUT: 504,
  INCOMPATIBLE_LESSON: 422,
  UNAUTHORIZED: 401,
  OBSERVABILITY_DISABLED: 503,
  INTERNAL: 500,
}

type Details = NonNullable<ApiError['error']['details']>

/** Error thrown by services/routes; turned into the shared ApiError body by the error handler. */
/** Internal detail about an AI provider failure. Never sent to clients as-is. */
export interface AiFailureMeta {
  category: AiFallbackCategory
  httpStatus?: number
  /** From a Retry-After header, when the provider sent one. */
  retryAfterMs?: number
}

export class AppError extends Error {
  readonly code: ErrorCode
  readonly details?: Details
  readonly retryable: boolean
  readonly ai?: AiFailureMeta

  constructor(code: ErrorCode, message: string, options: { details?: Details; retryable?: boolean; ai?: AiFailureMeta } = {}) {
    super(message)
    this.code = code
    this.details = options.details?.slice(0, 30)
    this.retryable = options.retryable ?? RETRYABLE.has(code)
    this.ai = options.ai
  }
}

export function sendError(res: Response, code: ErrorCode, message: string, details?: Details, retryable?: boolean): void {
  const body: ApiError = {
    error: { code, message: message.slice(0, 500), retryable: retryable ?? RETRYABLE.has(code), ...(details ? { details } : {}) },
  }
  res.status(STATUS[code]).json(body)
}

export function sendAppError(res: Response, err: AppError): void {
  sendError(res, err.code, err.message, err.details, err.retryable)
}

/** Validates `req.body` against a shared schema and replaces it with the parsed value. */
export function validateBody<T>(schema: ZodType<T>): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    const result = schema.safeParse(req.body)
    if (!result.success) {
      const details = result.error.issues.slice(0, 20).map((issue) => ({
        path: issue.path.join('.') || 'body',
        message: issue.message,
      }))
      const first = details[0]
      const summary = first ? `Invalid ${first.path}: ${first.message}` : 'Request body failed validation.'
      sendError(res, 'VALIDATION_FAILED', summary, details)
      return
    }
    req.body = result.data
    next()
  }
}

/** Placeholder for endpoints that are not enabled. */
export function notImplemented(feature: string): RequestHandler {
  return (_req, res) => sendError(res, 'NOT_IMPLEMENTED', `${feature} is not implemented yet.`)
}

export const isAbortError = (e: unknown): boolean =>
  e instanceof Error && (e.name === 'AbortError' || e.name === 'TimeoutError')
