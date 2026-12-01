# Handoff to Antigravity: Sherpa 2.0 branch

Branch: `feat/sherpa-learning-platform-v2` (based on `feat/final-integration`, which `main` already contains).
Not merged anywhere. Please review and integrate; nothing here needs a force-push or history rewrite.

## What the branch adds

- Ecto reliability: one time budget per question, bounded retries, optional second Gemini model, circuit breaker,
  spend guard, labelled offline answers with reasons, conversation history, provider status. See `docs/ai-providers.md`.
- Learning platform: dark/light theme, course contents with labs, projects and assessments, Digital Electronics
  practice (Boolean calculator, prediction, truth tables, circuit design lab, full adder), XP, streaks, badges,
  and the My learning dashboard. See `docs/SHERPA-2-TRACKER.md` for the full status list.

New routes: `/dashboard`, `/practice/:courseId`, `/lab/:lessonId`. Existing routes are unchanged.

## Deploying on Vercel

- `vercel.json` builds the frontend only (`frontend/dist`) with an SPA rewrite. The new routes need nothing extra.
- The Express backend (`backend/`) is not part of that build. Host it separately (or port it to functions) and set
  `VITE_API_BASE_URL` for the frontend build to its URL. Without a backend, Ecto and hints fall back to reviewed
  offline content and the app says so.
- Backend env (never in `VITE_` variables): `LLM_PROVIDER`, `GEMINI_API_KEY`, `GEMINI_MODEL`, optional
  `GEMINI_FALLBACK_MODEL`, `ELEVENLABS_API_KEY`, `ELEVENLABS_VOICE_ID`, `ELEVENLABS_TTS_MODEL`, `ELEVENLABS_STT_MODEL`,
  `AWS_REGION`/`BEDROCK_MODEL_ID` for Bedrock, `CORS_ORIGINS` (must include the Vercel domain), and the optional
  `AI_*` limits listed in `.env.example`.
- `index.html` has a small inline script that applies the saved theme before first paint. If you add a
  Content-Security-Policy, allow it with a hash or move it to a file.

## Tests that need a machine with real keys

Run these where `backend/.env` holds working keys. They were not run in the development workspace, which has none.

1. `npm run check:gemini -w backend`
2. `npm run check:elevenlabs -w backend`
3. `npm run dev`, then `npm run check:ecto-live -w backend` (one real question per course; exits non-zero if any falls back)
4. In the browser: ask Ecto a follow-up question, a general question ("What is 2 + 3?"), use the microphone, replay and stop.

Everything else is covered by `npm run check` and `npm run test:e2e`.

## Authentication (Codex)

No Google sign-in or firewall code is on this branch, and no branch with it existed in the repository when this
was written. Progress, XP and badges are stored per browser (`sherpa.progress.*`, `sherpa.activity.v1`). When
Codex's auth lands, the activity log in `frontend/src/features/learning/activity.ts` is the single place to sync
from; nothing else stores progress.
