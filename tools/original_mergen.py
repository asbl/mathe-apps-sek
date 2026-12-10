#!/usr/bin/env python3
"""Das Original (Remote „upstream“, Zweig main) in diese Engine mergen. Was in die App-Sammlung gehört, bleibt draußen:
die Apps (apps/, außer der Test-App z0_demo), ihre Browser-Tests (tests/e2e_<app>.js), dist/ und die Pages-Action des
Originals. Änderungen an Apps übernimmt die Sammlung selbst (mathe-apps: python3 tools/sammlung.py original).

    python3 tools/original_mergen.py            Rückgabe 0: gemergt oder nichts neu, 2: Konflikte von Hand lösen
"""
import subprocess
import sys

ENGINE_TESTS = {"baukasten", "index", "kern11", "learningview", "lib", "link", "regal", "z0_demo"}


def git(*args, check=True):
    r = subprocess.run(["git", *args], text=True, capture_output=True)
    if check and r.returncode:
        raise SystemExit(f"git {' '.join(args)}: {r.stderr.strip()}")
    return r.stdout


def draussen(path: str, apps: set) -> bool:
    if path.startswith("dist/handbuch/bilder/") or path == "dist/handbuch/seiten.json":
        return False                                    # Handbuch-Bilder und Seitenzahlen bleiben in der Engine
    if path.startswith("dist/") or path == ".github/workflows/pages.yml":
        return True
    if path.startswith("apps/"):
        return not path.startswith("apps/z0_demo/")
    if path.startswith("tests/e2e_") and path.endswith(".js"):
        name = path[len("tests/e2e_"):-3]
        return name in apps and name not in ENGINE_TESTS
    return False


git("fetch", "-q", "upstream", "main")
if subprocess.run(["git", "merge-base", "--is-ancestor", "upstream/main", "HEAD"]).returncode == 0:
    print("Original schon enthalten.")
    sys.exit(0)
apps = {p.split("/", 1)[1] for p in git("ls-tree", "--name-only", "upstream/main", "apps/").split()}
git("merge", "--no-ff", "--no-commit", "-m", "Original übernommen (upstream/main)", "upstream/main", check=False)
paths = set(git("ls-files", "--cached", "--others", "--exclude-standard").split("\n")) | set(git("diff", "--name-only", "--diff-filter=U").split("\n"))
weg = sorted(p for p in paths if p and draussen(p, apps))
for p in weg:
    git("rm", "-q", "-r", "-f", "--ignore-unmatch", "--", p)
    subprocess.run(["rm", "-rf", "--", p])
offen = [p for p in git("diff", "--name-only", "--diff-filter=U").split("\n") if p]
if offen:
    print("Konflikte von Hand lösen, dann „git commit“:\n  " + "\n  ".join(offen))
    sys.exit(2)
git("commit", "-q", "--no-edit")
print(f"Original gemergt; {len(weg)} Dateien bleiben in der App-Sammlung.")
