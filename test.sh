#!/bin/bash
# Baut eine App und führt alle Tests aus:  ./test.sh [app] [--shots] [--webkit]     (Standard: z0_demo)
# Umgebung: PW_PATH = Pfad zum playwright-Modul, CHROME_PATH = Chromium (optional), LA_APPS = Apps-Ordner (wie build.py).
cd "$(dirname "$0")" || exit 1
app=z0_demo; flags=()
for a in "$@"; do case "$a" in --*) flags+=("$a");; *) app="$a";; esac; done
[ -f tests/env.local.sh ] && . tests/env.local.sh
export PW_PATH=${PW_PATH:-playwright}
set -eo pipefail          # pipefail: ein fehlschlagender Test vor „| tail -1“ bricht ab
adir=$(node -e "process.stdout.write(require('./tests/appdirs.js').appDir(process.argv[1]) || '')" "$app")
[ -n "$adir" ] || { echo "App nicht gefunden: $app"; exit 1; }
python3 build.py "$app" --scorm
node tests/core.test.js | tail -1
node tests/learningview.test.js | tail -1
node tests/report.test.js | tail -1
node tests/erklaerung.test.js | tail -1
node "$adir/tasks.test.js" | tail -1
python3 tests/check_dist.py
e2e="tests/e2e_$app.js"; [ -f "$e2e" ] || e2e="$(dirname "$(dirname "$adir")")/tests/e2e_$app.js"      # App-Sammlung: tests/ neben apps/
node "$e2e" "${flags[@]}"
