#!/bin/bash
set -euo pipefail
cd "$(dirname "$0")"
sdk="${OWH_HOME:-../../openwrt-home}"
mkdir -p dist
node "$sdk/tools/build-panel.mjs" "$PWD" "${OWH_KEY:?Set OWH_KEY to the publisher PEM path}" "${1:-$PWD/dist/home.adfilter.owh}"
