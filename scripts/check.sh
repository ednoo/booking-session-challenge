#!/usr/bin/env bash
# Single gate: tsc --strict, ESLint, Prettier, tests. Runs in Docker.
# Requires the `api` service to define `pnpm check`.
set -euo pipefail
cd "$(dirname "$0")/.."
docker compose exec -T api pnpm check
