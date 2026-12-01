import {
  API_LIMITS,
  API_ROUTES,
  HealthResponseSchema,
  SttResponseSchema,
  TutorAnswerSchema,
  TutorHintResponseSchema,
  type HealthResponse,
  type SttResponse,
  type TutorAnswer,
  type TutorContext,
  type TutorHintResponse,
} from '@sherpa/shared'

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined)?.replace(/\/$/, '') ?? ''

function url(path: string): string {
  return `${API_BASE}${path}`
}

async function fetchWithTimeout(
  input: string,
  init: RequestInit,
  timeoutMs: number = API_LIMITS.requestTimeoutMs,
): Promise<Response> {
  const controller = new AbortController()
  const external = init.signal
  const onExternalAbort = () => controller.abort(external?.reason)
  if (external) {
    if (external.aborted) controller.abort(external.reason)
    else external.addEventListener('abort', onExternalAbort, { once: true })
  }
  const timer = window.setTimeout(() => controller.abort(new Error('Request timed out')), timeoutMs)
  try {
    return await fetch(input, { ...init, signal: controller.signal })
  } finally {
    window.clearTimeout(timer)
    external?.removeEventListener('abort', onExternalAbort)
  }
}

export async function checkApiHealth(signal?: AbortSignal): Promise<HealthResponse | null> {
  try {
    const res = await fetchWithTimeout(url(API_ROUTES.health.path), { method: 'GET', signal }, 4000)
    if (!res.ok) return null
    return HealthResponseSchema.parse(await res.json())
  } catch {
    return null
  }
}

/**
 * Asks Ecto (via Member 1's AWS Bedrock endpoint).
 * If the backend returns 501/503 or is unreachable, returns an explicitly
 * labelled `fallback` answer built from the reviewed lesson step guidance —
 * never pretending to be a live AI response.
 */
export async function askTutor(
  question: string,
  context: TutorContext,
  signal?: AbortSignal,
): Promise<TutorAnswer> {
  try {
    const res = await fetchWithTimeout(url(API_ROUTES.tutorAsk.path), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ question, context }),
      signal,
    })
    if (res.ok) {
      return TutorAnswerSchema.parse(await res.json())
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err
  }

  return buildFallbackAnswer(question, context)
}

export async function requestTutorHint(context: TutorContext, signal?: AbortSignal): Promise<TutorHintResponse> {
  try {
    const res = await fetchWithTimeout(url(API_ROUTES.tutorHint.path), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ context }),
      signal,
    })
    if (res.ok) {
      return TutorHintResponseSchema.parse(await res.json())
    }
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err
  }

  return {
    hint: context.stepHint,
    source: 'fallback',
  }
}

export async function synthesizeSpeech(text: string, signal?: AbortSignal): Promise<Blob | null> {
  try {
    const res = await fetchWithTimeout(url(API_ROUTES.tts.path), {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ text: text.slice(0, API_LIMITS.ttsChars), voice: 'ecto' }),
      signal,
    })
    if (!res.ok) return null
    const contentType = res.headers.get('content-type') ?? ''
    if (!contentType.includes('audio/')) return null
    return await res.blob()
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err
    return null
  }
}

export async function transcribeAudio(audioBlob: Blob, signal?: AbortSignal): Promise<SttResponse | null> {
  try {
    const form = new FormData()
    form.append('audio', audioBlob, 'question.webm')
    const res = await fetchWithTimeout(url(API_ROUTES.stt.path), {
      method: 'POST',
      body: form,
      signal,
    })
    if (!res.ok) return null
    return SttResponseSchema.parse(await res.json())
  } catch (err) {
    if (err instanceof DOMException && err.name === 'AbortError') throw err
    return null
  }
}

function buildFallbackAnswer(question: string, context: TutorContext): TutorAnswer {
  const q = question.toLowerCase()
  const state = context.simulatorState

  // Contextual offline guidance using actual simulator state
  if (q.includes('extrude') && state['mode'] === 'sketch') {
    return {
      source: 'fallback',
      suggestedTarget: 'cad.toolbar.finish-sketch',
      answer:
        'You are still in Sketch mode. Click Finish sketch in the toolbar first, then you can extrude your profile into a 3D solid.',
    }
  }
  if (q.includes('fillet') && state['solid.count'] === 0) {
    return {
      source: 'fallback',
      suggestedTarget: 'cad.toolbar.extrude',
      answer: 'Fillet rounds edges on a 3D solid. Extrude your sketch into a block first before applying a fillet.',
    }
  }
  if (q.includes('mistake') || q.includes('wrong') || q.includes('why')) {
    const detail = context.lastValidationFailure
      ? `Last check: ${context.lastValidationFailure} `
      : ''
    return {
      source: 'fallback',
      answer: `${detail}For "${context.stepTitle}": ${context.commonMistake} Tip: ${context.stepHint}`,
    }
  }

  return {
    source: 'fallback',
    answer: `Right now we're on "${context.stepTitle}". ${context.stepHint}`,
  }
}
