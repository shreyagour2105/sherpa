# Sherpa Integration & Evaluation 2 Report

- **Cloud VM Workspace**: `/home/antigravity/shreyagour2105/sherpa`
- **Local Mac Target Workspace**: `/Users/shreya/sherpa`
- **Integration Branch**: `feat/sherpa-integration`
- **Brownie Challenge 1 Branch**: `feat/brownie-whackiest` (`2683ba7014dabc17dae83e9ae4bad38057263d42`)
- **Date**: 2026-12-01

## 1. Member-by-Member & Branch Recovery Status

| Source | Expected Commit / Ref | Status in Cloud VM (`origin`) | Notes |
| --- | --- | --- | --- |
| Member 2 (`feat/frontend-ux`) | `cfda95a1af2d044fa56514f3b2495bc17aa9b4a6` | `origin/feat/frontend-ux` is at `ba00e3f`; `cfda95a` is unpublished | Only present on `/Users/shreya/sherpa`; Member 2's `ba00e3f` workspace design is preserved. |
| Member 4 (`feat/electronics-content-security`) | `b02d5398b497708d26132e7a8f77222218f8bb3c` | Not published on `origin` | Must be merged locally in `/Users/shreya/sherpa`. |
| Codex integration | `c09c8521a2914a29af179fe902ba92e2a888981e` | Not published on `origin` | Must be reconciled locally in `/Users/shreya/sherpa`. |
| Antigravity multi-course integration | `feat/sherpa-integration` | Implemented & verified here | 35 validated lessons across 4 courses. |
| Brownie Challenge 1 | `feat/brownie-whackiest` | Implemented & tested on isolated branch (`2683ba7`) | 9 wHACKiest prefixes, `.githooks/*`, `generate-readme.mjs`, GitHub Actions workflow. |

## 2. Course & Lesson Counts (Verified on `feat/sherpa-integration`)

- **3D CAD Fundamentals** (`onshape-sim`): **7** interactive lessons (`cad-orientation`, `cad-camera-controls`, `cad-sketch-planes`, `cad-sketch-extrude`, `cad-extrusion-solids`, `cad-fillets-edges`, `cad-mounting-bracket`) + 6 `Upcoming` lessons.
- **GitHub Essentials** (`github-sim`): **8** interactive lessons (`github-explore-repo` through `github-merge-pr`).
- **Git Fundamentals** (`git-sim`): **10** interactive lessons (`git-init` through `git-workflow-challenge`).
- **MATLAB and GNU Octave** (`octave-sim`): **10** interactive lessons (`octave-command-window` through `octave-signal-project`).
- **Total**: **35** validated interactive lessons (`npx tsx scripts/content/validate-lessons.ts`: 35/35 passed).

## 3. Ecto Chatbot & Voice Integration

- **Chatbot Regression Fixes**:
  - Updated `content/faq/tutor-faq.json` (`cad-sketch-vs-solid` and `cad-reset-view`):
    - `"Why does a part start as a flat sketch?"` -> `"A sketch defines the two-dimensional shape and dimensions of your part. Extrusion then turns that profile into a three-dimensional solid."`
    - `"How do I get back to the default view?"` -> `"Click Reset view to restore the default camera orientation."`
  - Replaced `"I can't reach my thinking service right now..."` in `backend/src/routes/tutor.ts` and `frontend/src/services/offline.ts` with step-grounded offline guidance.
  - Verified `cad-sketch-planes.json` hints reference the Front plane accurately.
- **ElevenLabs & AWS Bedrock**:
  - Frontend (`CaptionBar.tsx` -> `useNarration` -> `useAudioPlayer`, `TutorPanel.tsx` -> `useTutor`) routes TTS to `POST /api/voice/tts` and STT (`MediaRecorder`) to `POST /api/voice/stt` with no browser `speechSynthesis` fallback.
  - On the Cloud VM, `backend/.env` has no ElevenLabs/AWS credentials configured (`/api/health` reports `not_configured`); live provider verification must be run on `/Users/shreya/sherpa` where private `.env` and AWS CLI credentials reside.

## 4. Security & Deployment Readiness

- **Dependency Audit**: `npm audit --omit=dev --audit-level=high` -> `found 0 vulnerabilities`.
- **Deployment Configs**:
  - `vercel.json`: builds `@sherpa/shared` + `frontend`, outputs `frontend/dist`, SPA rewrite.
  - `render.yaml` & `backend/Dockerfile`: non-root `sherpa` user on Node 22, installs `ffmpeg` (includes `ffprobe`), exposes `/api/health`.
  - `frontend/src/services/api.ts`: consumes `VITE_API_BASE_URL` for cross-origin production requests.

## 5. Verification Results (Cloud VM)

- `npm run check`: **passed** (ESLint 0 errors, `tsc` across all workspaces + `tsconfig.e2e.json`, **135/135** Vitest tests: `shared` 9/9, `backend` 34/34, `frontend` 92/92, production builds for `frontend` & `backend`).
- `scripts/brownie/whackiest.test.mjs`: **3/3** passed on `feat/brownie-whackiest`.
- `npm run test:e2e`: **10/10** Playwright + Axe Core tests passed in Chrome.

## 6. Starting Sherpa & Sharing Preview

```bash
# Local development (from repo root)
npm install
npm run dev
# Frontend: http://localhost:5173 · Backend: http://localhost:3001
```

To share a protected preview with all four members:
1. Deploy `backend/` to Render using `render.yaml` with private `ELEVENLABS_API_KEY`, `AWS_*`, and `CORS_ORIGIN=https://<your-vercel-domain>`.
2. Deploy `frontend/` to Vercel using `vercel.json` with `VITE_API_BASE_URL=https://<your-render-service>.onrender.com` and enable Vercel Deployment Protection (password/SSO) before sharing the URL.
