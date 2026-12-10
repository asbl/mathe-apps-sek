#!/usr/bin/env python3
"""Abgleich mit einem Upstream-Repository per Dreiwege-Patch (pin-basiert, nicht per Merge).

    python3 tools/original_mergen.py --remote upstream --stand ORIGINAL [--bis <commit>] [--pruefen]

Der Stand des letzten Abgleichs steht in der Datei --stand (z. B. ORIGINAL im Repo-Wurzelverzeichnis). Anders als
bei einem Merge braucht der Abgleich dadurch keinen gemeinsamen Vorfahren (merge-base) mit dem Upstream – die
Git-History dieses Repos darf also bereinigt (git filter-repo) oder frisch aufgebaut sein, ohne dass der
Abgleich bricht.

Übernommen wird alles außer: App-Sammlung (apps/ außer z0_demo, Browser-Tests der Apps, dist/ außer
Handbuch-Bilder/-Seitenzahlen) sowie eigene Repo-Dateien (README.md, dieses Werkzeug, .github/workflows/, die
Stand-Datei). Rückgabe 0: übernommen oder nichts neu, 2: Konflikte von Hand lösen.
"""
import argparse
import subprocess
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ENGINE_TESTS = {"baukasten", "index", "kern11", "learningview", "lib", "link", "regal", "z0_demo"}


def git(*args, check=True):
    r = subprocess.run(["git", *args], cwd=ROOT, text=True, capture_output=True)
    if check and r.returncode:
        raise SystemExit(f"git {' '.join(args)}: {r.stderr.strip()}")
    return r.stdout


def draussen(path: str, apps: set, stand: str) -> bool:
    if path in (stand, "ORIGINAL", "GRUNDSCHUL-ENGINE", "README.md", "tools/original_mergen.py") or path.startswith(".github/workflows/"):
        return True                                     # eigene Dateien dieses Forks
    if path.startswith("dist/handbuch/bilder/") or path == "dist/handbuch/seiten.json":
        return False                                    # Handbuch-Bilder und Seitenzahlen bleiben in der Engine
    if path.startswith("dist/"):
        return True                                     # Build-Ausgabe bleibt draußen
    if path.startswith("apps/"):
        return not path.startswith("apps/z0_demo/")     # Apps übernimmt die App-Sammlung selbst
    if path.startswith("tests/e2e_") and path.endswith(".js"):
        name = path[len("tests/e2e_"):-3]
        return name in apps and name not in ENGINE_TESTS
    return False


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--remote", required=True, help="Remote-Name des Upstream (z. B. upstream)")
    ap.add_argument("--stand", required=True, help="Datei mit dem Stand des letzten Abgleichs (z. B. ORIGINAL)")
    ap.add_argument("--bis", default=None, help="Ziel-Commit statt FETCH_HEAD")
    ap.add_argument("--pruefen", action="store_true", help="nur anzeigen, nichts anwenden")
    a = ap.parse_args()

    stand = ROOT / a.stand
    if not stand.exists() or not stand.read_text().strip():
        raise SystemExit(f"{a.stand} fehlt/ist leer – initial setzen auf: git merge-base HEAD {a.remote}/main")
    alt = stand.read_text().strip()
    git("fetch", "-q", a.remote, "main")
    neu = a.bis or git("rev-parse", "FETCH_HEAD").strip()
    if neu == alt:
        print(f"{a.remote}/main unverändert ({alt[:7]}).")
        return 0
    apps = set()
    for rev in (alt, neu):
        apps |= {p.split("/", 1)[1] for p in git("ls-tree", "--name-only", rev, "apps/").split()}
    geaendert = [p for p in git("diff", "--name-only", "--no-renames", alt, neu).splitlines() if p and not draussen(p, apps, a.stand)]
    if not geaendert:
        print(f"{a.remote}/main {alt[:7]} → {neu[:7]}: keine Änderung an Engine-Dateien.")
        if not a.pruefen:
            stand.write_text(neu + "\n")
            git("add", a.stand)
        return 0
    log = git("log", "--oneline", f"{alt}..{neu}", "--", *geaendert).strip()
    print(f"{a.remote}/main {alt[:7]} → {neu[:7]}, {len(geaendert)} Dateien:\n{log}")
    if a.pruefen:
        return 0
    diff = git("diff", "--binary", "--no-renames", alt, neu, "--", *geaendert)
    r = subprocess.run(["git", "apply", "--3way", "--index", "-"], cwd=ROOT, input=diff, text=True, capture_output=True)
    print(r.stdout + r.stderr)
    stand.write_text(neu + "\n")
    git("add", a.stand)
    if r.returncode:
        print("Konflikte – Konfliktmarken in den genannten Dateien auflösen, dann committen.")
        return 2
    print("Übernommen. Prüfen mit: ./test.sh")
    return 0


if __name__ == "__main__":
    sys.exit(main())
