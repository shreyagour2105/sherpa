# Sherpa frontend (Member 2): UX, routes, Ecto and the ghost overlay

Branch: `feat/frontend-ux`. Member 1's `feat/ai-backend-services` is merged in so the tutor, voice and generation screens run against the real API. Nothing in `engine/`, `simulators/`, `backend/`, `shared/` or `content/` was changed.

## Routes

| Route | What it is |
|---|---|
| `/` | Landing page. The hero clip was recorded from the real CAD lesson (`scripts/record-demo.mjs`). |
| `/courses` | Searchable catalogue of 12 courses, filtered by category and availability. Empty state included. |
| `/courses/:courseId` | Course detail: the course’s real lessons. A course still being built would show a syllabus preview plus checked open resources, never a fake lesson. |
| `/learn/:lessonId` | Learning workspace. Plays reviewed lessons from `content/lessons` and validated generated lessons kept in this browser tab. |
| `/generate` | Lesson generation via `POST /api/lessons/generate`. Results are validated with `parseAndCheckLesson` before they can be launched. |
| `/about` | Mission, how the product is built, limitations, and the source/licence registry from `content/sources/registry.json`. |
| `/lessons/:id` | Old links redirect to `/learn/:id`. |

## Course registry (`features/catalogue/courses.ts`)

There is one registry, and every page reads from it. It holds the 12 courses from the Member 2 brief. Where courses overlap with Member 1's proposed `content/catalogue.json`, it reuses that file's ids and resource links.

**Status is derived, not typed by hand.** A course is `available` only when its simulator is registered as available **and** all of its lessons pass `parseAndCheckLesson`. On `exp/all-courses` all twelve courses are Interactive (see “Practice simulators” below). No durations, lesson counts or percentages are shown for content that doesn't exist yet.

⚠️ **Team decision needed:** Member 1's `content/catalogue.json` proposes a different 12. It includes circuits, technical drawing, 3D printing and mechanics; the brief instead has C, Web Development, Cybersecurity and Blender. Pick one list. The frontend registry can then be generated from `content/catalogue.json` once that file carries difficulty, prerequisites, objectives and modules.

Blender has no resource link yet, because its manual couldn't be checked from the build environment.

## Learning workspace (`features/workspace`)

The workspace uses Member 3's `lessonEngine` and `CadSimulator` unchanged. It contains:

- A compact top bar with the course and lesson title and a tool switcher. GitHub and Git appear as disabled and labelled "in development" or "upcoming".
- A left rail with the course's lessons, step list, progress bar and sources.
- A caption bar with Ecto's dock, step narration, feedback, hint, Replay and a voice toggle. Narration plays cached `step.audioUrl` first, then live TTS, and otherwise shows captions only. Its status is always labelled ("Cached narration", "Live voice", "Voice unavailable · captions only").
- A reset confirmation using a native `<dialog>`.
- A completion panel that describes what the learner actually built, read from the simulator state.
- A polite live region that announces the current step for screen readers.
- A 15-second inactivity hint that calls `POST /api/tutor/hint` with `reason: "inactivity"`, which never calls Bedrock. It falls back to the lesson's own hint.

## Ghost overlay (`features/ecto/GhostOverlay.tsx`)

- Finds controls by `data-sherpa-target` and re-measures on resize, scroll and layout changes. Target ids are validated against the shared kebab-case pattern before any DOM query.
- The spotlight mask and ring spring between targets.
- The cursor demonstrates click, type, select, point and drag paths. It lands within about 550 ms; e2e tests check that it lands within 4 px of the target centre.
- The speech bubble picks the nearest spot that covers neither the target nor any of the step's `allowedTargets`. This logic is in `placement.ts` and unit-tested.
- Everything is `pointer-events: none` and `aria-hidden`. The ghost never performs an action, and only the engine advances steps (both checked in e2e tests).
- If the target is missing (for example a 3D `scene` target), nothing is drawn. With reduced motion, the cursor jumps straight to the target.

## Ecto (`features/ecto/Ecto.tsx`)

Ecto is one original SVG with these moods: idle, talking, pointing, listening, thinking, success and confused. A Web Audio analyser drives the mouth from playback volume, with no phoneme lip-sync. `ectoMood.ts` decides the mood from the tutor state, narration, mistakes and the lesson's `emotion`. Ecto is docked outside the canvas.

## Tutor (`features/tutor`)

The tutor is a floating "Ask Ecto" control that opens a compact panel. It supports:

- Typed questions, voice questions (MediaRecorder → `/api/voice/stt`, 30 s maximum) and three contextual suggested questions based on the step and the learner's last mistake.
- Answers from `/api/tutor/ask` with the live `TutorContext`.
- Spoken answers through `/api/voice/tts`, plus Replay answer, Stop audio and Cancel.
- Labelled states: recording, transcribing, thinking, speaking, and errors with Retry.
- Clear messages when microphone permission is denied or no microphone is found.

Every answer is labelled "Live AI answer" or "Offline reviewed answer". Narration pauses while the learner records and resumes afterwards. The panel closes with Escape and never resets the lesson.

## Not built (by design or gate)

- **GitHub simulator:** brief §12 allows it only after the CAD hero lesson works with cached narration **and** the team approves CP-2. Neither has happened yet, so the GitHub course stays "In development".
- **Voice end to end:** this hasn't been verified with real keys. No ElevenLabs or Bedrock keys were available, so the backend ran in its labelled fallback mode. With keys, check narration volume and mouth sync, the STT round trip, and spoken answers.

## Verification

```bash
npm run check          # lint, typecheck, 31 frontend + backend + shared unit tests, build
npm run test:e2e       # 6 Chrome tests incl. Member 3's CAD lesson and axe scans
node scripts/record-demo.mjs   # re-record the landing clip (dev server on :5173)
```

The e2e tests cover:

- Navigation from the landing page through the catalogue and course pages into a lesson.
- Upcoming courses opening a syllabus preview only.
- The ghost landing on its target without blocking clicks or advancing on its own.
- Reset confirmation.
- The keyboard-opened tutor panel.
- Reduced motion.
- 404 and missing-lesson states.
- Zero axe violations on the landing page, the catalogue and the workspace.

## Screenshots (real product)

`docs/screenshots/`: `landing.jpg`, `landing-mobile.jpg`, `catalogue.jpg`, `course-preview.jpg`, `workspace-ghost.jpg`, `workspace-mistake.jpg`, `workspace-tutor.jpg`, `workspace-complete.jpg`, `generate.jpg`.

## User journey

1. On the landing page, the learner sees the recorded clip and clicks **Start the 3D CAD course**.
2. Lesson 1 (*Finding your way around*) teaches camera controls. Lesson 2 (*Sketch and extrude*) builds the block.
3. In each step, the ghost moves to the control, the screen dims around it, and Ecto narrates. The learner does the action, and the engine checks it before moving on.
4. When the learner makes a mistake, Ecto looks confused and the explanation appears in red. **Hint** gives a reviewed or AI hint, and **Ask Ecto** answers "why?" using the current step.
5. On completion, the panel shows what the learner built, and they can practise again or move on.
6. Instructors use **Generate a lesson**: they paste a transcript, Bedrock drafts the steps, Sherpa validates them, and the lesson opens in the same player.

## Three-minute demo script

| Time | Beat |
|---|---|
| 0:00–0:20 | Landing page. "Engineering tools have hundreds of buttons. Tutorials show you; Sherpa teaches you." Point at the recorded clip. |
| 0:20–1:30 | Open the CAD lesson. Let Ecto demonstrate **Sketch**. Click it, then deliberately click **Front plane** to show the mistake feedback and Ecto's confused face. Fix it, draw the rectangle, set 60 × 40, then extrude 20 mm. The completion panel names the real 60 × 40 × 20 mm block. |
| 1:30–2:05 | Open **Ask Ecto** and say "Why do I need to dimension this sketch?" Show the transcript, the spoken answer and the live/offline label. |
| 2:05–2:40 | **Generate a lesson**: paste a short transcript and generate. Point out the validation and the source credit, then open it in the player. |
| 2:40–3:00 | The catalogue. "Twelve tracks, honestly labelled: CAD is interactive today, GitHub is next. Any open course, any hard tool, one ghost." |

Backup: if Wi-Fi fails, the landing clip and reviewed lessons work offline, and all AI replies fall back to reviewed content with clear labels. Before judging, record a full run with `scripts/record-demo.mjs` or with screen capture.

## Offline preview and server-down fallback

- If the Sherpa server can't be reached at all, the frontend answers from the same reviewed content the backend uses offline: tutor answers from `content/faq/tutor-faq.json` (same matching rule), lesson hints, and the reviewed sample lesson for generation. Everything is labelled offline. Real server errors (rate limits, validation) still show an error with Retry.
- `npm run build:preview` builds a static, server-free preview (`frontend/dist-preview`) with in-page routing and an "Offline preview" banner. It can be hosted anywhere static, or used as a backup demo.

## GitHub Essentials course (github-sim)

- **Simulator:** `frontend/src/simulators/github/`. It's a deterministic, GitHub-style repository with branches, an editor, commits, history, the clone menu, star/watch/fork, issues (labels, assignees, close), pull requests (diff, checks, comments, merge, delete branch, and "Fixes #1" auto-closing the issue), Actions runs and releases. A practice banner is always shown, there's no GitHub branding, and it makes no network calls.
- **Contract:** `shared/src/simulators/github-sim.ts` defines 59 targets, 36 actions and 40 fields, and is registered as `available` in `shared/src/registry.ts`. ⚠️ This is a shared-contract change, so the team needs to sign off.
- **Player:** `features/workspace/LessonPlayer.tsx` is simulator-agnostic; CAD and GitHub are thin wrappers. When a step's control is on another tab or sub-tab, Ecto points at that tab first (`simulators/github/guideTarget.ts`).
- **Lessons** (`content/lessons/github-*.json`, Member 1's folder):
  1. Repo tour
  2. Branch and commit
  3. Pull request review
  4. Issues
  5. Fix an issue end to end
  6. Forks, Actions and releases
- **Not covered:** Projects, Discussions, Wiki, Codespaces, branch protection and settings. The course page says so.
- **UX changes from review:**
  - There's no speech bubble beside the cursor; learners read the step in the caption bar.
  - The caption bar stays undimmed under the spotlight (`data-sherpa-reveal`).
  - Controls that are locked during an edit are disabled with a reason, not refused.
- **Tests:**
  - Reducer tests, plus engine tests that play every lesson including the mistake paths.
  - `tests/e2e/github-course.spec.ts`.
  - `tests/e2e/github-journey.spec.ts`, which walks all six lessons as a learner and checks at every step that Ecto points at a visible control.
- **Backend tests touched (Member 1):** the reviewed-lesson list, and the unavailable-simulator test now uses `git-sim`.

## Practice simulators for the other ten courses (`exp/all-courses`, experimental)

Branch `exp/all-courses` (local, not pushed) gives every course in the catalogue three interactive lessons, each on its own small practice simulator. All are original, deterministic browser simulations: no learner code is executed (`eval`/`Function` are never used), nothing reaches a real service, and every view says so.

| Course | Simulator id | What the learner does |
| --- | --- | --- |
| Git Fundamentals | `git-sim` | Terminal with a modelled Git: init, status, add, commit (+ `--amend`), diff, log, branch, switch, merge. |
| Linux and Shell | `linux-sim` | Shell over an in-memory filesystem with a live file tree: navigation, mkdir/mv/cp/rm, grep, pipes, redirection, man. |
| MATLAB and GNU Octave | `octave-sim` | Command Window with a hand-written parser: vectors, matrices, ranges, element-wise operators, functions, plot with labels. |
| Python Programming | `python-sim` | Interactive prompt for a beginner subset of Python 3: values, lists, built-ins, f-strings, if/for (one-line and blocks), real error types. |
| C Programming | `c-sim` | hello.c editor plus terminal; a simulated gcc reports gcc-style errors/warnings and “runs” straight-line programs (integer division, casts, printf formats). The binary is old until you rebuild. |
| Arduino | `arduino-sim` | Sketch editor with snippets, Verify/Upload, a board with the pin-13 LED, a potentiometer and a Serial Monitor. |
| KiCad and PCB Design | `kicad-sim` | Schematic (symbols, wires, ERC), footprint assignment, PCB (update, route ratsnest, DRC). |
| Web Development | `web-sim` | index.html / style.css / script.js editor with a safe live preview (allowlisted tags and CSS properties; the Like-button handler is recognised, not run). |
| Cybersecurity Fundamentals | `security-sim` | A made-up, deliberately vulnerable app in the page: SQL injection → parameterised query, IDOR → ownership check, plain-text passwords → hashing and rate limits. |
| Blender | `blender-sim` | three.js viewport with Outliner and properties: select, move, add, scale, Bevel, Shade Smooth, materials, render. |

**How it fits together**

- Contracts: `shared/src/simulators/practice.ts` (targets, ≤ 40 fields each, shared action vocabulary `set_text | run | click | select`), registered in `shared/src/registry.ts`. **This is a shared-contract change and needs team sign-off.**
- Frontend: each simulator is a `PracticeSim` (`frontend/src/simulators/<name>/`) — `init(lessonId)`, a pure reducer, `fields`, a view and an optional `guide`. `init` takes the lesson id so lesson 2 starts where lesson 1 would have left off. `PracticeLessonPlayer` plays any of them through the unchanged `LessonPlayer` and lesson engine.
- Typing into terminals, editors and other free-form inputs is a neutral action; steps complete on simulator state, never on exact keystrokes. Tabs, menus and selection are neutral too, so whatever Ecto points at (“open this first”) is always clickable.
- Lessons: `content/lessons/<course>-*.json` (30 files), all passing `parseAndCheckLesson`. Ten offline FAQ answers were added to `content/faq/tutor-faq.json` for each simulator’s suggested question.
- Landing: the showcase is a vertical list of every interactive course; new courses use screenshots from `scripts/capture-course-shots.mjs`.

**Verification**

- `frontend/src/engine/practiceLessons.test.ts` replays a learner’s solution (`tests/practiceSolutions.ts`) for all 30 lessons through each reducer, and checks that wherever Ecto points is clickable in that step, including after the learner wanders off.
- `tests/e2e/practice-journeys.spec.ts` plays all 30 lessons in Chrome; `tests/e2e/practice-offpath.spec.ts` makes typical mistakes (typos, stale builds, wrong tab, wrong object, Restart step) and runs axe on every simulator.
