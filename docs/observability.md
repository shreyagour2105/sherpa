# Application Observability Dashboard

Brownie Challenge 3 adds a protected, live operations view to Sherpa. It is an extension of the existing Express API and React app, not a separate demo: the same middleware stack records real traffic from every page and API call, and the dashboard reads the recorded events.

## Run it

1. Add a dashboard token to the root `.env` (or `backend/.env`):

   ```dotenv
   OBSERVABILITY_ADMIN_TOKEN=replace-with-at-least-16-characters
   ```

   Optionally set `OBSERVABILITY_DIR`, `OBSERVABILITY_RETENTION_DAYS` and `OBSERVABILITY_SESSION_SALT` (see `.env.example`).

2. Start the app:

   ```bash
   npm run dev
   ```

3. Open <http://localhost:5173/admin/observability> and paste the token.

The backend records traffic even when no token is set. Without a token the dashboard API returns `503 OBSERVABILITY_DISABLED`; set the token and restart the backend to enable access. The token is kept in the tab's `sessionStorage` only and is never part of the frontend bundle.

## What is measured

Every real HTTP request is recorded when its response finishes:

- method, normalised path (query strings removed), status code and server-side duration;
- anonymous session key: an HMAC of the app's per-browser visitor id, or of IP + user agent when no visitor id is present;
- **never** request bodies, query strings, headers, raw IP addresses, learner answers or audio.

Learner page navigations send a tiny anonymous page-view beacon (`POST /api/observability/pageview`). It is recorded as a page view, not as an HTTP request.

| Panel | Definition |
| --- | --- |
| Requests / min | Real HTTP requests in the selected window divided by the window length. |
| Error rate | Requests with status ≥ 400 divided by all requests. 4xx and 5xx are also split out. |
| Average latency | Mean measured server response time. P50/P95/P99 are exact nearest-rank percentiles over the recorded durations in the window. |
| Active sessions | Distinct salted session keys seen in the last 5 minutes. |
| Traffic chart | Requests per minute (forest), failed requests (terracotta) and page views (sage line). |
| Latency chart | Average and P95 response time per minute. |
| Error log | Up to 20 recent 4xx/5xx requests in the window. |
| Recent activity | Up to 25 of the newest requests and page views across the app. |
| Endpoints | Request volume, failures, average and P95 latency per normalised route. |

The window selector offers 5, 15, 30 and 60 minutes and the panel auto-refreshes every 5 seconds (paused while the tab is hidden).

## Honest numbers, not simulations

- Counts are incremented only when a real response finishes or a real page navigation is sent.
- No metric is seeded, hardcoded or generated for display.
- `retention.events` in the API response is the number of events the figures were derived from.
- `retention.persistenceHealthy` turns false if the append-only log cannot be written; the UI then says metrics are in memory only.

## Non-recursive monitoring

The request observer skips anything under `/api/observability`, so overview polling cannot inflate requests, latency, errors or active sessions. The page-view beacon is excluded from request counts, and the frontend tracker skips `/admin/*`. CORS preflight (`OPTIONS`) is also excluded because it is transport overhead rather than learner activity.

## Storage and retention

Events are appended as JSON lines to one file per UTC day, under `data/observability/` in the backend process working directory (normally `backend/data/observability/` when started with `npm run dev`):

```text
data/observability/events-YYYY-MM-DD.jsonl
```

The directory is gitignored. On startup the backend loads retained events into in-memory one-minute buckets, so metrics survive restarts without a database. Defaults: 7 days and a 50,000-event load cap. Old files are deleted on startup once they are outside the retention period.

The store is safe for concurrent requests in one Node process: memory updates are synchronous and disk appends are serialised through one promise chain. It is intentionally not a distributed store.

## Security and privacy

- The dashboard API requires `Authorization: Bearer <OBSERVABILITY_ADMIN_TOKEN>` (16+ characters). Tokens shorter than 16 characters are treated as unset.
- Constant-time digest comparison; `Cache-Control: no-store`; `Vary: Authorization`; separate rate limit (120/min).
- CORS still honours `CORS_ORIGINS`.
- The token gate explains the server-side setup and never claims to be configured when it is not.
- Session ids are truncated HMACs. Raw visitor ids and IP addresses are never persisted.
- Paths are truncated to 200 characters; UUIDs, long numbers and long hex tokens are folded to `:id`, `:n` and `:token` so endpoint cardinality stays bounded.

## Five genuine actions to verify

With the app running and the dashboard open in a second tab:

1. **Open the catalogue** (`/courses`) — a page-view event appears; page views and active sessions increase.
2. **Open a course and start a lesson** (`/courses/cad`, then `/learn/cad-orientation`) — two more page views; recent activity lists both paths.
3. **Ask Ecto a question** in a lesson — a real `POST /api/tutor/ask` request appears with its status and duration; requests/min and latency update.
4. **Request a hint** — `POST /api/tutor/hint` is recorded; endpoint volume and average latency update.
5. **Request narration** (or any failing action such as an unknown API path) — a `POST /api/voice/tts` event is recorded; if it fails, the error count, error rate and error log change together.

Then confirm the overview request itself does not increase `requests.total`, and that polling continues to show a stable count when the app is idle.

## API

| Endpoint | Behaviour |
| --- | --- |
| `GET /api/observability/overview?window=15` | Bearer-protected aggregate defined by `ObservabilityOverviewSchema` in `@sherpa/shared`. |
| `POST /api/observability/pageview` | Anonymous page-view beacon with `{ "path": "/courses" }`; validates against known learner routes and returns 204. |

## Limitations

- Server-side latency only; browser render time is not measured.
- One process owns one JSONL directory. Running multiple backend replicas would produce separate in-memory views (the files are append-only and could be aggregated later).
- Render's default filesystem is ephemeral. Attach a persistent disk or export the log if events must survive redeploys.
- Active sessions are approximate: private-mode browsers without a visitor id fall back to salted IP + user agent.
- Page views require JavaScript; direct HTML fetches are not counted as page views, though their API traffic is.
- The page-view beacon is anonymous and rate-limited. A client can deliberately send extra valid page views, so treat page views as an engagement signal rather than an audited count.
- The 60-minute dashboard window is intentionally bounded by the in-memory retention design.

## Files

- `shared/src/observability.ts` — schemas, route constants, limits.
- `backend/src/observability/store.ts` — event log, aggregation, exact percentiles.
- `backend/src/observability/middleware.ts` — request observer, path folding, anonymous sessions, page-path validation.
- `backend/src/routes/observability.ts` — bearer auth, overview and page-view routes.
- `backend/src/app.ts`, `backend/src/deps.ts`, `backend/src/config.ts` — wiring and configuration.
- `frontend/src/pages/ObservabilityPage.tsx` — token gate and dashboard.
- `frontend/src/components/PageViewTracker.tsx`, `frontend/src/services/api.ts` — anonymous page-view beacon and protected fetch.
- `backend/test/observability.test.ts`, `frontend/src/services/api.test.ts`, `frontend/src/pages/ObservabilityPage.test.tsx` — coverage.
