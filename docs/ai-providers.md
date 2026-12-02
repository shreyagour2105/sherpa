# Ecto's AI provider: configuration and reliability

Ecto answers learner questions through one AI provider chosen in `backend/.env`. Keys stay on the
backend; nothing with a key is ever sent to the browser or put in a `VITE_` variable.

## Choosing a provider

| Setting | Meaning |
| --- | --- |
| `LLM_PROVIDER=gemini` | Google Gemini with `GEMINI_API_KEY` and `GEMINI_MODEL`. |
| `GEMINI_FALLBACK_MODEL` | Optional second Gemini model on the same key, used only when the first is overloaded (5xx), rate-limited (429) or not found (404). |
| `LLM_PROVIDER=bedrock` | AWS Bedrock with `AWS_REGION` and `BEDROCK_MODEL_ID` (credentials from the AWS chain). |

Requests are never moved to a different paid provider automatically. Gemini → Bedrock only happens
if you change `LLM_PROVIDER` yourself.

## Reliability limits (optional, defaults shown)

| Variable | Default | What it does |
| --- | --- | --- |
| `AI_CALL_TIMEOUT_MS` | 12000 | Longest a single HTTP call to the provider may take. |
| `AI_TUTOR_BUDGET_MS` | 16500 | Total time for one learner question, across every retry and model. Kept under the 20 s request deadline so a slow provider ends in a labelled offline answer, never an HTTP 504. |
| `AI_MAX_ATTEMPTS` | 3 | Most provider calls per question, primary and fallback model together. |
| `AI_BREAKER_THRESHOLD` | 4 | Consecutive failures that open a model's circuit breaker. |
| `AI_BREAKER_OPEN_MS` | 30000 | How long an open breaker skips that model before one probe call. |
| `AI_REQUESTS_PER_MINUTE` | 60 | Spend guard per server. |
| `AI_DAILY_REQUEST_LIMIT` | 2000 | Spend guard per server per day. |

What is retried and what is not:

- **Retried** (with jittered backoff, honouring `Retry-After`, only if it fits the time budget):
  overloaded or unavailable (500/502/503/504), timeouts, network errors.
- **Switched to the fallback model without waiting:** 429 rate limit, 404 model not found.
- **Never retried:** invalid or missing key (401/403 — this also opens every breaker), invalid
  request (400), content blocked by the provider's safety filter.

## What learners see

Every answer is labelled **Online AI** or **Reviewed offline guidance**. Offline answers come with a
short notice saying why (for example "The AI service is busy… try again in about 12 s") and a
**Try live AI again** button that resends the same question. Offline guidance only answers when a
reviewed FAQ entry really matches the question, or when the learner asks for help with the current
step. Otherwise Ecto says it has no reviewed offline answer and won't guess.

`GET /api/health` reports `ai.status` (`online`, `degraded`, `offline`, `not_configured`), the
models, the breaker state and the last failure category. It never includes keys.

## Checking it live

1. `npm run check:gemini -w backend` — confirms the key and model work (direct provider call).
2. `npm run dev`, then in a second terminal `npm run check:ecto-live -w backend` — asks the running
   backend one real question per course simulator and prints whether each answer was live. It exits
   non-zero if any answer fell back, and prints the fallback category.

`npm run dev` refuses to start if another backend is already using port 8787 and tells you which
folder that backend runs from, so you never test against stale code.
