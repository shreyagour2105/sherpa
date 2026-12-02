# Team update: all 13 courses interactive (branch `feat/all-courses`)

Please review before anything goes into `main`. No pull request into `main` has been opened.

## What's on the branches
- **`feat/frontend-ux`**: landing course showcase, the preview starts on the landing page, meta/OG tags and the phone header (commit `033d06f`).
- **`feat/all-courses`** (new, built on `feat/frontend-ux`):
  - 10 practice simulators with 3 lessons each: Git, Linux, Octave, Python, C, Arduino, KiCad, Web, Cybersecurity and Blender.
  - Merges of `feat/ai-backend-services` (Member 1) and `feat/electronics-content-security` (Niharika).
  - In total, 13 interactive courses and 46 lessons.
- **Verified:** 159 unit tests and 72 Playwright tests pass, including axe accessibility checks on every simulator.

## Needs team sign-off (shared contract changes)
- New simulator contracts in `shared/src/simulators/`: `github-sim.ts` and `practice.ts` (10 simulators).
- Registration of those simulators and `digital-electronics-sim` in `shared/src/registry.ts` (`SIMULATOR_IDS` ordering).
- The course order: Digital Electronics is currently 2nd, as Niharika placed it.

## Files touched in other members' folders
- **Member 1:**
  - `content/lessons/*`: new lessons
  - `content/faq/tutor-faq.json`: offline answers for each simulator
  - `backend/test/platform.test.ts` and `backend/test/ai.test.ts`
  - `backend/src/content/store.ts`: an offline fallback lesson for every simulator
- **Member 3:** `frontend/src/engine/lessonEngine.ts`, with two fixes labelled in the code.
- **Niharika:**
  - Her branch rewrote `LessonPlayer`, `CompletionPanel`, `ToolSwitcher` and `LearnPage` from an older base. The current versions were kept.
  - Her simulator runs unchanged through `features/workspace/DigitalElectronicsLessonPlayer.tsx`.
  - Small fix for her: the Truth Table placeholder is missing spaces ("ClickGenerate truth tableto").

## Changes made today
- The Generate page offers every registered simulator, not only CAD, GitHub and Git.
- The backend has a reviewed fallback lesson for every simulator, covered by a test.
- Ecto's "types …" badge has stronger contrast, and the accessibility tests wait for the ghost's fade-in to finish. This fixed 3 intermittent failures.

## Still needs API keys (on the laptop that runs the backend)
- Run `npm run setup`, then `npm run dev`. Then check that live Ask Ecto, the mic and "Voice on" work.
- Recording narration for all 210 steps is about 24,500 characters, which may exceed the ElevenLabs free plan. Record the hero lessons first.
