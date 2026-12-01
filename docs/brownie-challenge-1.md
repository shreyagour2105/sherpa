# Brownie Challenge 1 — wHACKiest Commit Classifier & Personalized README

## Overview

This branch (`feat/brownie-whackiest`) implements:

1. **Staged-diff commit classification** (`scripts/brownie/whackiest.mjs`): inspects staged files and diff hunks and classifies them into one of the nine wHACKiest prefixes:
   - `whack:` — major new feature
   - `unbreak:` — bugfix / regression fix
   - `polish:` — UI / styling / UX refinement
   - `brainwave:` — AI / algorithm / tutor enhancement
   - `experiment:` — prototype / spike / sandbox
   - `blueprint:` — schemas, contracts, config, hooks, workflows
   - `scribble:` — documentation & markdown
   - `tune:` — performance / caching / latency tuning
   - `checkpoint:` — milestone / backup snapshot
2. **Developer review & approval** (`.githooks/prepare-commit-msg` and `.githooks/commit-msg`): proposes the classified commit message and prompts `[A]ccept / [E]dit / [C]ancel` in interactive terminals, then enforces a valid wHACKiest prefix on commit.
3. **Personalized README generator** (`scripts/brownie/generate-readme.mjs`): reads `package.json`, workspaces, `content/lessons/`, `.github/workflows/`, and recent Git commits to render `docs/GENERATED_README.md`.
4. **GitHub Actions automation** (`.github/workflows/whackiest-commit-readme.yml`): validates push commits and checks the README snapshot.

## Setup & Demonstration

```bash
bash scripts/brownie/install-hooks.sh
node scripts/brownie/whackiest.mjs --suggest
node scripts/brownie/generate-readme.mjs
npx vitest run scripts/brownie/whackiest.test.mjs
```
