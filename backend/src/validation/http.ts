import type { ApiError, ErrorCode } from '@sherpa/shared'
import type { NextFunction, Request, RequestHandler, Response } from 'express'
import type { ZodType } from 'zod'

const RETRYABLE: ReadonlySet<ErrorCode> = new Set(['RATE_LIMITED', 'UPSTREAM_UNAVAILABLE', 'UPSTREAM_TIMEOUT'])

const STATUS: Record<ErrorCode, number> = {
  BAD_REQUEST: 400,
  VALIDATION_FAILED: 422,
  PAYLOAD_TOO_LARGE: 413,
  RATE_LIMITED: 429,
  NOT_FOUND: 404,
  NOT_IMPLEMENTED: 501,
  UPSTREAM_UNAVAILABLE: 503,
  UPSTREAM_TIMEOUT: 504,
  INCOMPATIBLE_LESSON: 422,
  INTERNAL: 500,
}

export function sendError(
  res: Response,
  code: ErrorCode,
  message: string,
  details?: NonNullable<ApiError['error']['details']>,
): void {
  const body: ApiError = { error: { code, message, retryable: RETRYABLE.has(code), ...(details ? { details } : {}) } }
  res.status(STATUS[code]).json(body)
}

/** Validates `req.body` against a shared schema and replaces it with the parsed value. */
export function validateBody<T>(schema: ZodType<T>): RequestHandler {
  return (req: Request, res: Response, next: NextFunction) => {
    const result = schema.safeParse(req.body)
    if (!result.success) {
      sendError(
        res,
        'VALIDATION_FAILED',
        'Request body failed validation.',
        result.error.issues.slice(0, 20).map((issue) => ({ path: issue.path.join('.'), message: issue.message })),
      )
      return
    }
    req.body = result.data
    next()
  }
}

/** Placeholder for endpoints whose services are owned by another team member. */
export function notImplemented(feature: string): RequestHandler {
  return (_req, res) => sendError(res, 'NOT_IMPLEMENTED', `${feature} is not implemented yet.`)
}
