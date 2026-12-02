#!/usr/bin/env bash
# Scraypr deploy bootstrap (v27).
# Kept deliberately minimal: no pipelines, no heredocs. The build command pulls
# the source bundle from SRC_URL and extracts it over the checked-out tree.
set -euo pipefail
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"
echo "scraypr: fetching source bundle"
curl -sSL --retry 4 --retry-delay 3 --max-time 600 -o /tmp/src.tgz "$SRC_URL"
ls -l /tmp/src.tgz
tar xzf /tmp/src.tgz -C "$ROOT"
echo "scraypr: source extracted"
