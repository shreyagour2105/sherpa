#!/usr/bin/env bash
set -euo pipefail
chmod +x .githooks/pre-commit .githooks/prepare-commit-msg .githooks/commit-msg
git config core.hooksPath .githooks
echo "Installed wHACKiest Git hooks at .githooks"
