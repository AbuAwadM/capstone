#!/usr/bin/env bash
# Downloads the AI runtime (Hermes) into vendor/, which git ignores. Run it before
# "uv sync": pyproject.toml installs Hermes from that folder. Your Mac, CI and Render
# all use this script, so they get the same version. Running it again is harmless.
#
# To upgrade Hermes: change both values, run this script, run "uv lock", run the tests.
set -euo pipefail

HERMES_TAG="v1.0.4"
HERMES_COMMIT="3158e0779add50282a6fa69e16e4eb2a26a9a623"

cd "$(dirname "$0")/.."
dir="vendor/hermes-agent"

if [ ! -e "$dir/.git" ]; then
  if [ -e "$dir" ]; then
    echo "$dir exists but is not a git checkout. Move it away and run this again." >&2
    exit 1
  fi
  git -c advice.detachedHead=false clone --quiet --depth 1 --branch "$HERMES_TAG" \
    https://github.com/NousResearch/hermes-agent.git "$dir"
fi

actual="$(git -C "$dir" rev-parse HEAD)"
if [ "$actual" != "$HERMES_COMMIT" ]; then
  echo "Hermes is at $actual, expected $HERMES_COMMIT ($HERMES_TAG)." >&2
  echo "Move $dir away and run this again." >&2
  exit 1
fi

# Hermes' private folder, for when HERMES_HOME points here (Render does).
mkdir -p .hermes-home
cp integrations/ai_agent/hermes_config.yaml .hermes-home/config.yaml
echo "Hermes $HERMES_TAG is ready."
