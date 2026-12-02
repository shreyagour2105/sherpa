# Sherpa backend (Member 1): how to use it

The backend implements the shared API contract in `shared/src/api.ts` exactly. **`@sherpa/shared` was not changed.** Where Member 1's brief needed more, the backend accepts *optional* extra fields. These are listed under "Proposals" below and become shared contract changes only if the team agrees.

## Run

```bash
npm install
cp .env.example .env          # or backend/.env; both are loaded
npm run dev:backend           # http://localhost:8787 (the Vite dev server proxies /api)
npm run check                 # lint + typecheck + tests + build
npm run validate:content -w backend   # every lesson vs schema + capability registry
npm run check:bedrock -w backend      # lists Claude models/profiles in your region, runs a real call, prints latency
npm run check:elevenlabs -w backend   # TTS + STT round trip, saves a sample clip to the OS temp folder
npm run audio:pregen -w backend       # caches narration for every reviewed step into content/audio/
```

The backend works with no keys at all. AI answers then come from reviewed content and are marked `source: "fallback"`.

## Endpoints (all per `shared/src/api.ts`)

| Endpoint | Behaviour |
|---|---|
| `GET /api/health` | `integrations.bedrock` / `elevenlabs` show `configured` or `not_configured`. Secrets are never returned. |
| `POST /api/lessons/generate` | Bedrock generates a lesson, which is validated with `parseAndCheckLesson` (the same check the player uses). It gets **one** retry with the validation errors; after that it returns `422 INCOMPATIBLE_LESSON` with `details`. The server sets `id` (`gen-…`) and `sources`. If Bedrock is down or not configured, it returns the reviewed `cad-sketch-extrude` lesson marked `source: "fallback"`. Deadline: 60 s, because a lesson can take two model attempts. |
| `POST /api/tutor/ask` | Ecto's answer uses `context` (step, `simulatorState`, `lastAction`, `lastValidationFailure`). `suggestedTarget` is dropped unless it's a real target in the registry. Without Bedrock, it answers from reviewed answers in `content/faq/`, marked `fallback`. Identical concurrent questions share one model call. |
| `POST /api/tutor/hint` | Reviewed hints come first, with no AI call: the simulator's own `lastAction.message`, then state rules (e.g. "finish the sketch before extruding"), then `stepHint` (0 wrong attempts), then `commonMistake` (1). AI is used only from 2 wrong attempts on, at most once per learner and step every 20 s. |
| `POST /api/voice/tts` | Returns `audio/mpeg`. The **`X-Sherpa-Source`** response header is `live` or `fallback` (cached or pre-recorded). Narration recorded by `audio:pregen` is served even when ElevenLabs is offline. |
| `POST /api/voice/stt` | Multipart field `audio`, at most 2 MB, in webm/ogg/wav/mp3/mp4. Returns `{ transcript, source: "live" }`. The audio is held in memory only and never stored or logged. |
| `POST /api/github/tour` | Stretch feature. Returns `501 NOT_IMPLEMENTED` until `GITHUB_TOUR_ENABLED=true`. It only makes GET requests, rejects private repos, and reads at most 200 files to depth 3 plus a README truncated to 4,000 characters. If AI is unavailable it falls back to a name-based tour. |
| `GET /api/lessons`, `GET /api/lessons/:id` | Read-only access to reviewed (and recently generated) lessons. These are additive endpoints. |
| `GET /audio/<lessonId>/<stepId>.mp3` | Pre-generated narration that matches the `audioUrl` pattern in `LessonStepSchema`. |
| `GET /api/observability/overview?window=15` | Bearer-protected live aggregate: requests/min, error rate, average/P95 latency, active sessions, charts, error log, recent activity and endpoints. |
| `POST /api/observability/pageview` | Anonymous page-view beacon (`{ "path": "/courses" }`); validates known learner routes and returns 204. It is not counted as an HTTP request. |

Errors always use `ApiErrorSchema`. Rate limits per IP per minute: 60 overall; 20 for generate, tutor and tour; 30 for voice. If the client disconnects (for example, `AbortController` on a cancelled voice question), the backend stops the upstream Bedrock or ElevenLabs call too.

## Application observability (Brownie Challenge 3)

The dashboard is an extension of the same Express app, not a separate service. Every real request is recorded at response finish with method, normalised path, status and duration. A small anonymous page-view beacon covers client-side navigation. Metrics are derived only from those recorded events.

- Set `OBSERVABILITY_ADMIN_TOKEN` (16+ characters) to enable the dashboard API. Without it, traffic is still recorded and the API returns `503 OBSERVABILITY_DISABLED`.
- The dashboard route is `/admin/observability`. The token is entered in the browser and kept in session storage; it is not built into the frontend.
- Events are appended to `data/observability/events-YYYY-MM-DD.jsonl` (gitignored) and loaded into one-minute buckets on startup.
- `/api/observability/*` requests, the page-view beacon and CORS preflights are excluded from application traffic, so monitoring never counts itself.
- No request bodies, query strings, raw IPs or learner answers are stored. Session ids are truncated HMACs.

See [`docs/observability.md`](observability.md) for definitions, verification steps and limitations.

## Proposals for the team (optional fields the backend already accepts)

1. **`GenerateLessonRequest`**: add `sourceText` (200–20,000 characters), `sourceTitle`, `sourceUrl`, `sourceLicence`, `objectives[]` and `allowFallback` (default `true`). These let authors generate a lesson from a pasted transcript or source, as the brief requires. The source text is treated as untrusted data.
2. **`TutorHintRequest`**: add `reason: 'inactivity' | 'requested' | 'mistake'`. With `inactivity`, the backend **never** calls Bedrock. Please send it from the player's 15-second idle timer.
3. **Frontend (Member 2)**: proxy `/audio` like `/api` in `vite.config.ts` (`'/audio': { target: 'http://localhost:8787' }`), and add a matching rewrite on Vercel, so `step.audioUrl` plays. Read `X-Sherpa-Source` on TTS responses to label cached audio.
4. **Lesson content**: after `audio:pregen -- --write-audio-urls`, each reviewed step gets an `audioUrl`. This rewrites `content/lessons/*.json`, so run it only once the narration text is final.

## Content (owned by Member 1)

- `content/lessons/cad-orientation.json` is a new Module A warm-up (orbit, pan, zoom, reset view, planes). It uses only existing CAD targets and fields.
- `content/sources/registry.json` is the source and licence registry. Every source is currently *reference-only*: concepts were checked against it and no text was copied. Pro Git is CC BY-NC-SA, so link to it only. The FreeCAD wiki states two different licences, so confirm the specific page before adapting any text.
- `content/catalogue.json` is a **proposed** 12-course catalogue: CAD `available`, GitHub `in_development`, the rest `upcoming`. The server refuses to start if a course marked `available` has no reviewed lesson.
- `content/faq/tutor-faq.json` holds reviewed answers to common questions (sketch vs solid, why dimension, extrude not working, Git vs GitHub, and so on).
- No fillet lesson: the CAD simulator has no fillet tool. Ecto explains fillets conceptually and says the tool isn't available yet.

## Example requests and responses

`content/fixtures/*.json` holds one example per endpoint and outcome (live, fallback, error), recorded from the real Express app. The "live" examples used a scripted model, so their wording is illustrative, but the shapes are exact. Member 2 can use them to build the UI before the keys are set up.

## Temporary backup AI provider (while Bedrock is blocked)

All the team's AWS accounts currently get `ValidationException: Operation not allowed` from Bedrock (new-account verification). As the shared instructions require for an unavailable dependency, the backend has a **clearly labelled, opt-in** backup:

- Set `LLM_PROVIDER=gemini`, `GEMINI_API_KEY` (from aistudio.google.com) and optionally `GEMINI_MODEL`. Check with `npm run check:gemini -w backend`.
- It sits behind the same `LlmClient` interface. All output still passes the same schema and capability validation, and gets the same untrusted-data handling.
- `/api/health` still reports `bedrock: not_configured`. The server logs a warning at startup, and generated lessons credit "Google Gemini (temporary backup provider)" in their attribution.
- Bedrock remains the production service. When AWS access works, set `LLM_PROVIDER=bedrock` (or remove the line) and restart. No code changes are needed.
