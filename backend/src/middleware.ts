import type { RequestHandler, Response } from 'express'
import { sendError } from './validation/http'

/**
 * Per-request deadline + cancellation. Upstream calls receive `res.locals.signal`, which aborts when
 * the deadline passes OR the client disconnects (e.g. the learner cancels a voice question), so
 * Bedrock/ElevenLabs work stops instead of running on for nobody.
 */
export function requestDeadline(ms: number): RequestHandler {
  return (_req, res, next) => {
    const controller = new AbortController()
    res.locals.signal = controller.signal
    const timer = setTimeout(() => {
      controller.abort(new DOMException('Request deadline exceeded', 'TimeoutError'))
      if (!res.headersSent) sendError(res, 'UPSTREAM_TIMEOUT', 'The request took too long. Please try again.')
    }, ms)
    res.on('finish', () => clearTimeout(timer))
    res.on('close', () => {
      clearTimeout(timer)
      if (!res.writableFinished) controller.abort(new DOMException('Client disconnected', 'AbortError'))
    })
    next()
  }
}

export const signalOf = (res: Response): AbortSignal => res.locals.signal as AbortSignal
