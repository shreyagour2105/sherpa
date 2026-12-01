# Sherpa — Shared Contracts & Integration Guide

This document describes the shared TypeScript contracts in `@sherpa/shared` (`shared/src/`) so all three members can work independently against stable interfaces.

## Workspaces

- `shared/` (`@sherpa/shared`): Zod schemas, declarative completion predicates, simulator capability registry, and API contracts.
- `backend/` (`@sherpa/backend`): Express 5 API server (`PORT=8787` by default) with CORS, rate limiting, request body limits, timeouts, and schema validation.
- `frontend/` (`@sherpa/frontend`): React + Vite + TypeScript + Tailwind CSS v4 + Three.js (`@react-three/fiber` / `@react-three/drei`).

## API Contract (`shared/src/api.ts`)

| Method & Path | Request Schema | Response Schema | Owner |
|---|---|---|---|
| `GET /api/health` | — | `HealthResponseSchema` | Shared / M3 |
| `POST /api/lessons/generate` | `GenerateLessonRequestSchema` | `GenerateLessonResponseSchema` | Member 1 (Bedrock) |
| `POST /api/tutor/ask` | `TutorAskRequestSchema` | `TutorAnswerSchema` | Member 1 (Bedrock) |
| `POST /api/tutor/hint` | `TutorHintRequestSchema` | `TutorHintResponseSchema` | Member 1 (Bedrock) |
| `POST /api/voice/tts` | `TtsRequestSchema` | `audio/mpeg` binary stream | Member 1 (ElevenLabs) |
| `POST /api/voice/stt` | `multipart/form-data` (`audio` <= 2 MB) | `SttResponseSchema` | Member 1 (ElevenLabs) |
| `POST /api/github/tour` | `GithubTourRequestSchema` | `GithubTourResponseSchema` | Member 1 (read-only GitHub) |

All error responses use `ApiErrorSchema`:
`{ error: { code, message, retryable, details? } }`.

All AI/voice responses include `source: 'live' | 'fallback'` so the UI can clearly distinguish live responses from offline fallbacks.

## Lesson & Predicate Contract (`shared/src/lesson.ts`, `shared/src/predicates.ts`)

- Lessons are validated by `parseAndCheckLesson(json)` (`shared/src/registry.ts`), which checks both `LessonSchema` and `validateLessonCompatibility(lesson, caps)`.
- Completion checks are declarative ASTs (`PredicateSchema`): `equals`, `notEquals`, `oneOf`, `inRange`, `actionPerformed`, `all`, `any`, `not`. Arbitrary JS/eval is never used.
- Every step specifies `target` (a registered `TargetId`), `ghostAction`, `completion`, `hint`, `commonMistake`, and optional `allowedTargets` and `mistakes`.

## Ghost Cursor & Target Identifiers (`shared/src/simulators/onshape-sim.ts`)

Member 2's ghost cursor and spotlight overlay locate controls using `data-sherpa-target="<targetId>"` on DOM elements (and projected coordinates for `scene` targets). All valid CAD target IDs are exported in `CAD_TARGET_IDS`.

## Tutor Context (`shared/src/tutor.ts`)

The lesson engine exposes a compact `TutorContext` object containing `lessonId`, `stepId`, `stepIndex`, `simulatorState` (max 40 flat allowlisted fields), `lastAction`, `lastValidationFailure`, and `incorrectAttempts`. Member 2 passes this to `/api/tutor/ask` and `/api/tutor/hint`.
