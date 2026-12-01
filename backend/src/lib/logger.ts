import pino from 'pino'

/**
 * Structured logger. Request bodies (questions, transcripts, audio) are never logged;
 * redaction is a second line of defence for anything logged by mistake.
 */
export function createLogger(level: string) {
  return pino({
    level,
    redact: {
      paths: ['*.apiKey', '*.token', '*.secretAccessKey', '*.accessKeyId', '*.sessionToken', '*.audio', '*.transcript', '*.question'],
      censor: '[redacted]',
    },
  })
}
export type Logger = ReturnType<typeof createLogger>
