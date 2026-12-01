# Sherpa 2.0 — Ecto Intelligence, Voice & Provider Reliability Handoff

## Branch & Commit Summary

- **Repository**: `https://github.com/uvcederulo-json/sherpa`
- **Branch**: `feat/ecto-intelligence-voice`
- **GitHub Branch URL**: `https://github.com/uvcederulo-json/sherpa/tree/feat/ecto-intelligence-voice`
- **Integration Baseline (`feat/final-integration`)**: `d836f41ea02cf05cbe63f22f636f3dd9cb0def4e` (incorporating Render Dockerfile fix `58c50d2` and single-service build `1825c94`)
- **Starting Commit on `feat/ecto-intelligence-voice`**: `4823b58e0e90f223097f8f012bfd3645489c1c4b`
- **Latest Implementation Commit (pre-handoff doc)**: `c84b330`

## Changed & Added Files

### Shared (`@sherpa/shared`)
- `shared/src/ectoIntelligence.ts` (new) — Bounded safe arithmetic parser (no `eval`/`Function`), history sanitization, assessment-override guard, 5-course simulator troubleshooting (`diagnoseSimulatorIssue`), educational knowledge topics, FAQ matcher, and honest offline limitation (`NO_OFFLINE_ANSWER`).
- `shared/src/speechNormalize.ts` (new) — Natural speech normalization (strips Markdown, summarizes code blocks, expands math/units/acronyms).
- `shared/src/api.ts` — Added `TutorAnswerOriginSchema` (`live_gemini`, `live_bedrock`, `fallback_provider`, `offline_reviewed`, `unavailable_fallback`) and optional `origin` field on `TutorAnswerSchema` and `TutorHintResponseSchema`.
- `shared/src/index.ts` — Exported `ectoIntelligence` and `speechNormalize`.
- `shared/src/ectoIntelligence.test.ts` (new) — Regression tests for all 13 benchmark questions, safe arithmetic, security guards, and speech normalization.

### Backend (`@sherpa/backend`)
- `backend/src/services/resilience.ts` (new) — `CircuitBreaker`, `ConcurrencyLimiter`, `HourlyBudget` (global + guest caps), and `ResilientProviderChain`.
- `backend/src/services/gemini.ts` — Added HTTP `502`/`504` retries alongside `429`/`503`, `Retry-After` header parsing, 256 KB response size limit, malformed JSON handling, and `provider: 'gemini'` tagging.
- `backend/src/services/llm.ts` — Propagated `provider` and `isFallbackProvider` metadata through `LlmResult` and `generateStructured`.
- `backend/src/config.ts` — Set default `GEMINI_MODEL` to `gemini-3.1-flash-lite`; added `providerOrder` (`LLM_PROVIDER_ORDER`) and `budget` settings.
- `backend/src/deps.ts` & `backend/src/app.ts` — Wired `ResilientProviderChain` and `HourlyBudget` in `buildDeps`.
- `backend/src/services/faq.ts` & `backend/src/services/hints.ts` — Delegated FAQ matching and simulator diagnostics to `@sherpa/shared`.
- `backend/src/routes/tutor.ts` — Integrated `resolveOfflineEctoResponse`, `sanitizeTutorHistory`, `HourlyBudget`, modular `subjectKeyOf(req)`, and explicit `origin` reporting.
- `backend/test/resilience.test.ts` (new) — Tests for 429/502/504/Retry-After, malformed/oversized responses, circuit breaker open/half-open/recovery, concurrency limits, hourly budgets, and provider origin distinction.

### Frontend (`@sherpa/frontend`)
- `frontend/src/features/ecto/useAudioPlayer.ts` — Real browser media event handling (`playing`, `waiting`, `stalled`, `ended`, `error`), pending promise resolution on `stop()`, volume & playback speed controls, autoplay block detection, and resource cleanup.
- `frontend/src/features/ecto/useNarration.ts` — Uses `onPlaying` callback so `playing` state reflects actual media playback start.
- `frontend/src/features/ecto/ectoMood.ts` — Mapped `generating_speech` and `buffering` phases to Ecto's `thinking` mood.
- `frontend/src/features/tutor/useTutor.ts` — Complete voice state machine (`idle -> recording -> transcribing -> thinking -> generating_speech -> buffering -> speaking -> idle`), `normalizeForSpeech`, editable transcription (`reviewTranscript` + `onTranscriptReady`), lesson-switch/unmount cleanup, and volume/speed state.
- `frontend/src/features/tutor/TutorPanel.tsx` — Distinct `SourceTag` origin labels, push-to-talk + click-to-record, editable voice toggle, volume slider, playback speed selector, and stop/cancel controls.
- `frontend/src/services/offline.ts`, `frontend/src/services/api.ts`, `frontend/src/features/lessons/lessonRegistry.ts` — Delegated offline answering to `@sherpa/shared` with conversation history support.
- `frontend/src/features/tutor/voiceLifecycle.test.tsx` (new) & `frontend/src/services/offline.test.ts` — Tests for media event ordering, mic permission denial, recording cancellation, and honest offline limits.

## Architecture

1. **Unified Offline Intelligence (`@sherpa/shared`)**: Both `backend/src/routes/tutor.ts` and `frontend/src/services/offline.ts` call `resolveOfflineEctoResponse`, ensuring identical offline behavior, safe arithmetic, 5-course troubleshooting, and honest limitations without duplicating logic.
2. **Provider Resilience (`ResilientProviderChain`)**: Configured providers are executed in explicit order (`LLM_PROVIDER_ORDER` or `LLM_PROVIDER`). Each provider is protected by its own `CircuitBreaker` and `ConcurrencyLimiter`, while `HourlyBudget` bounds global and per-guest token/request usage.
3. **Voice State Machine (`useTutor` + `useAudioPlayer`)**: `TutorPhase` tracks `idle`, `recording`, `transcribing`, `thinking`, `generating_speech`, `buffering`, `speaking`, and `error`. `speaking` only activates when the browser `playing` media event fires; stopping or interrupting resolves pending promises and revokes object URLs and `MediaStream` tracks.

## Verification & Test Results

All automated checks were executed locally against mocked providers/audio (no unauthorized paid live API calls were made):

- `npm run check` (lint, typecheck, unit/integration tests, production builds): **PASSED**
  - `@sherpa/shared`: 14/14 tests passed (2 test files)
  - `@sherpa/backend`: 53/53 tests passed (6 test files)
  - `@sherpa/frontend`: 112/112 tests passed (21 test files)
  - `eslint` & `tsc`: 0 errors
- `npm run test:e2e` (Playwright Chromium): **11/11 tests passed**
- Lesson validation (`npx tsx scripts/content/validate-lessons.ts`): **43/43 lessons validated**
- Brownie Challenge tests (`npx vitest run scripts/brownie/whackiest.test.mjs`): **6/6 tests passed**
- Production dependency audit (`npm audit --omit=dev`): **0 vulnerabilities**
- Production Docker build (`docker build -f backend/Dockerfile -t sherpa:ecto-verify .`): **SUCCEEDED**

## Provider & Voice Verification Status

- **Providers (Mocked)**: Verified Gemini HTTP `429`/`502`/`503`/`504` retries, `Retry-After`, malformed JSON, oversized responses, `MAX_TOKENS` truncation, `401`/`403` immediate circuit trip, circuit breaker half-open recovery, concurrency limiter, hourly budget caps, and failover across `ResilientProviderChain`.
- **Providers (Live)**: Not executed (no paid live API keys invoked without authorization). In production, set `LLM_PROVIDER=gemini`, `GEMINI_API_KEY`, `GEMINI_MODEL=gemini-3.1-flash-lite` (and optional `GEMINI_FALLBACK_MODEL` or Bedrock credentials).
- **Voice (Mocked)**: Verified `Buffering audio…` -> `Ecto is answering aloud` (`playing` event) -> `idle` (`ended` event), mic `NotAllowedError` fallback to text, and `MediaStream` track cleanup on cancel.
- **Voice (Live)**: Not executed without live `ELEVENLABS_API_KEY`. Configured identity defaults preserved: `ELEVENLABS_VOICE_ID=XrExE9yKIg1WjnnlVkGX`, `ELEVENLABS_TTS_MODEL=eleven_multilingual_v2`, `ELEVENLABS_STT_MODEL=scribe_v1`.

## Authentication Integration Requirements

- `backend/src/routes/tutor.ts` uses `subjectKeyOf(req)` which checks `(req as Request & { user?: { id?: string } }).user?.id` before falling back to `guest:${req.ip || 'unknown'}`.
- When future OAuth/Supabase middleware populates `req.user.id`, per-user budgets and hint cooldowns will automatically key off authenticated user IDs without modifying tutor routes.

## Known Limitations

- In-memory `HourlyBudget`, `CircuitBreaker`, and `lastAiHint` cooldown maps are per-process; multi-instance horizontal scaling would require a shared store (e.g., Redis).
- Live Gemini, Bedrock, and ElevenLabs end-to-end calls require valid runtime secrets in Render environment variables.

## Render Deployment Compatibility

- Preserved single-service Express + React hosting (`frontend/dist` served by `backend/src/app.ts`).
- Preserved `@sherpa/shared` TypeScript source exports (`./src/index.ts`, no `shared/dist`).
- Preserved `ffmpeg`/`ffprobe`, `PORT` binding, and same-origin `/api/*` requests.
- Verified `docker build -f backend/Dockerfile` builds and installs production workspaces cleanly.

## Integration Plan Against `feat/final-integration`

1. Confirm `feat/final-integration` is at `d836f41` (or rebase `feat/ecto-intelligence-voice` onto latest `feat/final-integration` if new deployment commits landed).
2. Run `npm run check`, `npm run test:e2e`, and `docker build -f backend/Dockerfile .` after integration.
3. Open a PR from `feat/ecto-intelligence-voice` -> `feat/final-integration` (do not merge directly into `main` until PR review and Render staging smoke checks pass).
