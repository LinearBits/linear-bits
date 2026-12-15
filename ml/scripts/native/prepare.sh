#!/usr/bin/env bash
# Create local-native runtime directories (gitignored under .local/).
set -euo pipefail

ROOT="$(cd "$(dirname "$0")/../.." && pwd)"
cd "$ROOT"

mkdir -p \
  .local/mlflow/artifacts \
  .local/prefect \
  .local/dvc-storage \
  .local/reports \
  .local/logs \
  .local/run \
  data/datasets

# Keep empty dataset tree in git via .gitkeep when present.
touch data/datasets/.gitkeep 2>/dev/null || true

echo "native runtime ready under ${ROOT}/.local"
