# Sherpa 2.0 implementation tracker

Branch: `feat/sherpa-learning-platform-v2`, created from `origin/feat/final-integration`.
Not pushed, not merged. Status words follow the spec: **implemented and verified**,
**implemented but not live-tested**, **partial**, **blocked**, **planned**.

"Verified" below means checked by automated tests or a browser run in the development workspace.
Live provider calls (Gemini, Bedrock, ElevenLabs) could not run there because that workspace has
no API keys; those items are marked **implemented but not live-tested** until
`npm run check:ecto-live -w backend` passes on a machine with the real `backend/.env`.

## Phase 0: repository audit and baseline

Baseline on the starting commit, before any change:

| Check | Result |
| --- | --- |
| Lint, typecheck, build | pass |
| Unit tests | shared 9, backend 45, frontend 109 — all pass |
| Content validation | 43 lessons, 5 courses with simulators |
| Playwright (Chrome) | 10 of 11 pass; CAD hero lesson flaky under parallel workers (passes alone) |

Findings that shaped Phase 1:

- Retries happened in two layers, so one question could make up to 6 provider calls.
- The provider timeout (18 s) plus a validation retry could exceed the 20 s HTTP deadline, giving
  learners an HTTP 504 instead of an answer.
- Failures had no category, so the UI could not say why Ecto was offline.
- `/api/health` reported Bedrock status even when Gemini was the active provider.
- The browser's offline fallback pasted the current step hint as the answer to any question.
- No reviewed offline answers existed for Digital Electronics, and few for Git and GitHub.
- No conversation history was sent, so follow-up questions lost their meaning.

Status: **implemented and verified**.

## Phase 1: Ecto reliability

| Item | Status |
| --- | --- |
| Single time budget per question (16.5 s, under the 20 s deadline) | implemented and verified |
| Retries in one layer, max 3 calls, jittered backoff, `Retry-After` honoured | implemented and verified |
| Optional second Gemini model on 5xx / 429 / 404; never a different paid provider | implemented and verified (mocked) |
| No retry on bad key, bad request or blocked content | implemented and verified |
| Circuit breaker per model, half-open probe | implemented and verified |
| Per-minute and per-day spend guard | implemented and verified |
| Learner cancellation stops provider calls | implemented and verified |
| Structured failure categories and learner notices | implemented and verified |
| Honest offline guidance (relevant FAQ, step help only when asked, otherwise "won't guess") | implemented and verified |
| 10 new reviewed answers (Digital Electronics, Git, GitHub); 29 total | implemented and verified |
| Online / Reconnecting / Offline status and "Try live AI again" in the tutor panel | implemented and verified |
| Recent conversation (8 turns) sent as untrusted context | implemented and verified |
| General questions answered directly ("What is 2 + 3?" → 5) | implemented but not live-tested |
| Detailed-answer option | implemented but not live-tested |
| Health endpoint: AI status, models, breaker, last failure; no secrets | implemented and verified |
| Backend instance identity and stale-port check in `npm run dev` | implemented and verified |
| Voice recovery: "Retry voice" and "Read with browser voice" | implemented and verified (mocked); ElevenLabs not live-tested |
| Microphone permission instructions (browser and OS) | implemented and verified |
| Live Gemini answers in all 5 simulators | implemented but not live-tested; run `check:ecto-live` |
| Bedrock path under the new reliability layer | implemented but not live-tested |

After Phase 1: lint, typecheck and build pass; unit tests shared 9, backend 76, frontend 111;
content validation 43 lessons; Playwright 11 of 11 pass.

## Phases 2–8

Planned, per the specification. Not started.
