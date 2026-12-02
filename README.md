# Sherpa — Interactive Technical Education with Ecto

> Stop watching tutorials. Start building.

## Problem Statement

Most technical learners watch passive video tutorials in CAD, version control, digital logic, and numerical computing, yet still struggle when faced with a real workspace. Videos cannot see what a learner clicked, explain why an action failed, or adapt guidance to the actual state of the model, circuit, repository, or matrix.

## Sherpa's Solution

Sherpa pairs browser-native interactive simulators with **Ecto**, a context-aware AI guide and deterministic lesson engine. Instead of advancing on passive button clicks or video timestamps, Sherpa validates actual simulator state (`CadState`, `DeState`, `GithubState`, `GitState`, `OctaveState`), demonstrates targets with a non-blocking ghost cursor and contextual spotlight, and provides both live AI tutoring and reviewed offline fallback.

## Features & Novelty

- **5 Interactive Simulators, 43 Validated Lessons**: Real in-browser workspaces for 3D CAD, Digital Electronics, GitHub collaboration, Git CLI, and MATLAB/GNU Octave.
- **Deterministic Lesson Engine**: Steps advance only when allowlisted state predicates pass against real simulator state.
- **Ghost Cursor & Contextual Spotlight**: Demonstrates controls visually without intercepting pointer events or performing actions for the learner.
- **Ecto Voice & Tutor**: Contextual hints, conceptual FAQ answers, ElevenLabs TTS/STT (`eleven_multilingual_v2`, `scribe_v1`), and reviewed offline fallback when AI providers are unavailable.
- **Open Educational Content Pipeline**: Repeatable ingestion and Zod/capability validation (`scripts/content/`) with verified upstream licences in `content/sources/registry.json`.

## Technology Stack

- **Frontend**: React 19, TypeScript, Vite, Tailwind CSS, Three.js / React Three Fiber (`onshape-sim`), Math.js (`octave-sim`), Motion, React Router.
- **Backend**: Node.js 22, Express, Zod, AWS Bedrock (primary AI provider), Google Gemini (opt-in backup), ElevenLabs TTS/STT.
- **Shared Contracts**: `@sherpa/shared` (`LessonSchema`, `PredicateSchema`, `SIMULATOR_REGISTRY`).
- **Testing & Quality**: Vitest, Testing Library, Playwright, Axe Core (`@axe-core/playwright`), ESLint, TypeScript (`tsc -b`).

## Architecture Diagram

```mermaid
flowchart LR
  Learner["Learner Browser (React 19 + Simulators)"] -->|"Actions"| Engine["Deterministic Lesson Engine"]
  Engine -->|"State & Predicates"| Sim["5 Simulators (CAD / DE / GitHub / Git / Octave)"]
  Learner -->|"Ask / Voice"| Ecto["Ecto TutorPanel & CaptionBar"]
  Ecto -->|"HTTPS (VITE_API_BASE_URL)"| API["Express Backend (/api/tutor, /api/voice)"]
  API -->|"Primary LLM"| Bedrock["AWS Bedrock"]
  API -->|"Fallback"| FAQ["Reviewed Offline FAQ & Hints"]
  API -->|"TTS / STT"| Eleven["ElevenLabs (eleven_multilingual_v2 / scribe_v1)"]
```

## Interactive Courses

| Course | Simulator | Interactive Lessons | Highlights |
| --- | --- | --- | --- |
| **3D CAD Fundamentals** | `onshape-sim` | 7 curriculum + 3 extra | Sketch planes, rectangle dimensioning, extrusion, fillets, mounting bracket |
| **Digital Electronics** | `digital-electronics-sim` | 5 lessons + 15-Q quiz | Logic gates (AND/OR/NOT/NAND/NOR/XOR/XNOR), truth tables, Half-Adder |
| **GitHub Essentials** | `github-sim` | 8 lessons | Repo explorer, Markdown preview, branches, commits, PR review, issues, merge |
| **Git Fundamentals** | `git-sim` | 10 lessons | Safe CLI parser, staging inspector, SVG commit graph, branching, merging, remotes |
| **MATLAB & GNU Octave** | `octave-sim` | 10 lessons | Bounded Math.js interpreter, 1-based indexing, `A \\ b`, interactive SVG plotting |

## Brownie Challenge 1 — wHACKiest Commits & Adaptive README

- **Git Hooks**: `.githooks/pre-commit` (staged safety & secret scan), `.githooks/prepare-commit-msg` (diff classifier with `[A]ccept / [E]dit / [C]ancel`), `.githooks/commit-msg` (enforces all 9 prefixes: `whack`, `unbreak`, `polish`, `brainwave`, `experiment`, `blueprint`, `scribble`, `tune`, `checkpoint`).
- **Automated README**: `.github/workflows/whackiest-commit-readme.yml` runs `scripts/brownie/generate-readme.mjs --write` with `permissions: contents: write` and `[skip ci]` loop prevention, preserving manually authored sections.

## Brownie Challenge 3 — Application Observability Dashboard
**[Open Admin Dashboard](https://sherpa-zjv9.onrender.com/admin/observability)**

Administrator access token required for evaluation.

- **Live, genuine metrics**: requests per minute, failed requests and error rate, average/P50/P95/P99 latency, and distinct active sessions derived from real server responses and anonymous page views.
- **Protected dashboard**: `/admin/observability`, gated by a server-side `OBSERVABILITY_ADMIN_TOKEN`; the token never ships in the frontend bundle.
- **Whole-app coverage**: request middleware instruments every API and audio request, while a tiny beacon records learner page navigation. Dashboard polling and the beacon's own request are excluded, so monitoring cannot count itself.
- **Durable without a database**: append-only JSONL events in `backend/data/observability/` when run locally (gitignored) are reloaded into rolling in-memory buckets on restart.
- **Privacy by design**: only method, normalised path, status, duration and a salted HMAC session id are stored — no bodies, query strings, raw IPs or learner answers.

Run `npm run dev`, set `OBSERVABILITY_ADMIN_TOKEN` in `.env`, and open <http://localhost:5173/admin/observability>. Full definitions, verification steps and limitations are in [`docs/observability.md`](docs/observability.md).

## Deployment Configuration

- **Frontend (Vercel)**: `vercel.json` builds `@sherpa/shared` + `frontend` into `frontend/dist` with SPA rewrites and `VITE_API_BASE_URL`.
- **Backend (Render)**: `render.yaml` + `backend/Dockerfile` (non-root `sherpa` user on Node 22 with `ffmpeg`/`ffprobe`, `CORS_ORIGINS`, private `ELEVENLABS_API_KEY` & `AWS_*`).
- **Hosted Status**: Deployment configs are verified in-repo; live Vercel/Render provisioning requires account authorization from the project owner.

## Team Contributions

- **Member 1 (AI & Backend)**: Express API, AWS Bedrock & Gemini backup integration, ElevenLabs client, `npm run setup` wizard, content store & FAQ.
- **Member 2 (Frontend UX)**: Editorial warm-ivory/charcoal/sage design system, Landing/Catalogue/CourseDetail pages, `GhostOverlay`, `CaptionBar`, `TutorPanel`, `CourseShowcase`.
- **Member 3 (Simulators & Curriculum)**: 3D CAD 9-step engine & Three.js viewport, GitHub/Git/Octave simulators, 35-lesson multi-course expansion, content ingestion pipeline, Brownie Challenge 1.
- **Member 4 (Digital Electronics & Security)**: `digital-electronics-sim`, logic gates, truth tables, Half-Adder validation, `QuizPanel`, and security hardening.

<!-- SHERPA:AUTO-GENERATED-START -->
## Sherpa Architecture & Live Repository Snapshot

- **Package**: `sherpa` (v0.1.0)
- **Workspaces**: `shared`, `backend`, `frontend`
- **Interactive Lessons**: 71 total
  - **arduino**: 3 lesson(s)
  - **blender**: 3 lesson(s)
  - **c**: 3 lesson(s)
  - **cad**: 14 lesson(s)
  - **de**: 5 lesson(s)
  - **git**: 10 lesson(s)
  - **github**: 8 lesson(s)
  - **kicad**: 3 lesson(s)
  - **linux**: 3 lesson(s)
  - **octave**: 10 lesson(s)
  - **python**: 3 lesson(s)
  - **sec**: 3 lesson(s)
  - **web**: 3 lesson(s)
- **NPM Scripts**: `dev`, `dev:frontend`, `dev:backend`, `lint`, `typecheck`, `test`, `test:e2e`, `build`, `check`, `build:preview`, `setup`
- **GitHub Workflows**: `whackiest-commit-readme.yml`

### Setup & Usage

```bash
npm install
npm run dev          # Start frontend (:5173) and backend (:3001)
npm run check        # Lint, typecheck, unit tests, and production build
npm run test:e2e     # Playwright + Axe Core browser suite
```

### Recent Commits

- `1a56b86 unbreak: harden Safari/cross-device voice playback and finalize production audit`
- `1026bc0 scribble: update generated README sections [skip ci]`
- `6b274fa unbreak: validate runtime Supabase auth configuration`
- `e7f2a72 fix: copy tests/practiceSolutions.ts into the Docker build so tsc -b can type-check frontend tests`
- `a50a2e5 Merge feat/final-integration into feat/complete-learning-platform`

### wHACKiest Commit Prefixes

`whack:`, `unbreak:`, `polish:`, `brainwave:`, `experiment:`, `blueprint:`, `scribble:`, `tune:`, `checkpoint:`
<!-- SHERPA:AUTO-GENERATED-END -->
