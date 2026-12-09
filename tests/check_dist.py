#!/usr/bin/env python3
"""Prüft die gebauten Dateien in dist/ (T13.5): Dateigröße und keine Netzwerkzugriffe im Quelltext.
Erlaubt sind nur Namespace-URIs (z. B. http://www.w3.org/2000/svg) und die veröffentlichte Adresse der Apps
(build.WEB: Ziel der Direktlinks und QR-Codes, wird nie geladen) sowie die Ziel-Origin von LearningView (postMessage, wird nie geladen)."""
import re
import sys
import zipfile
from pathlib import Path

# python3 tests/check_dist.py [--dist <ordner>] [--web <adresse>]   (wie build.py: anderer Ausgabeordner, eigene Adresse)
_args = dict(zip(sys.argv[1::2], sys.argv[2::2]))
DIST = Path(_args["--dist"]).resolve() if "--dist" in _args else Path(__file__).resolve().parent.parent / "dist"
_WEB = re.escape(re.sub(r"^https?://", "", _args["--web"]).rstrip("/") + "/") + "|" if "--web" in _args else ""
TARGET, LIMIT = 400 * 1024, 800 * 1024
ALLOWED = re.compile(r"https?://(" + _WEB + r"www\.w3\.org/|www\.imsproject\.org/xsd/|www\.adlnet\.org/xsd/|www\.imsglobal\.org/xsd/|bingenberger\.github\.io/mathe_lernapps/|symbole\.urff\.app|learningview\.org(?![/\w.])|creativecommons\.org/licenses/by/4\.0/)")
FORBIDDEN = [r"https?://", r"\bfetch\s*\(", r"XMLHttpRequest", r"\bWebSocket\b", r"\bEventSource\b", r"sendBeacon", r"\bimport\s*\(", r"<link\b", r"<script[^>]+\bsrc=", r"@import", r"url\(\s*(?!['\"]?data:)"]
fails = 0
# Einziger erlaubter Netzzugriff: die eingebaute Erweiterung report.js (Meldung an material.it-teaching.de, nur mit
# Schülercode, https und außerhalb von SCORM aktiv; siehe docs/report-online-material.md). Ihr Abschnitt wird vor der
# Prüfung entfernt – bis zur nächsten Abschnittsmarke.
NETZ_ABSCHNITTE = [re.compile(r"/\* ===== core/erweiterungen/report\.js ===== \*/\n.*?(?=/\* ===== |\Z)", re.S)]


def check(name: str, text: str) -> None:
    global fails
    for sec in NETZ_ABSCHNITTE:
        text = sec.sub("", text)
    for pat in FORBIDDEN:
        if name == "baukasten.html" and pat == r"\bfetch\s*\(":      # Kursbaukasten: holt die App-Dateien von derselben Adresse (relativ)
            bad = [m for m in re.finditer(r"\bfetch\s*\(([^,)]*)", text) if m.group(1).strip() != "app.file"]
            for m in bad:
                print(f"  ✘ {name}: fetch nur mit app.file erlaubt: {m.group(0)!r}")
            fails += len(bad)
            continue
        for m in re.finditer(pat, text):
            if pat.startswith("https?") and ALLOWED.match(text, m.start()):
                continue
            line = text.count("\n", 0, m.start()) + 1
            print(f"  ✘ {name}:{line}: verbotenes Muster {pat!r}: …{text[max(0, m.start() - 30):m.end() + 40]!r}")
            fails += 1


files = sorted(DIST.glob("*.html"))
if not files:
    sys.exit("Keine HTML-Dateien in dist/ – erst build.py ausführen.")
for f in files:
    size = f.stat().st_size
    state = "ok" if size <= TARGET else ("über dem Ziel 400 KB" if size <= LIMIT else "ÜBER DER OBERGRENZE 800 KB")
    print(f"{f.name}: {size / 1024:.0f} KB ({state})")
    if size > LIMIT:
        fails += 1
    check(f.name, f.read_text(encoding="utf-8"))
for z in sorted((DIST / "scorm").glob("*.zip")):
    with zipfile.ZipFile(z) as zf:
        names = sorted(zf.namelist())
        if names != ["imsmanifest.xml", "index.html"]:
            print(f"  ✘ {z.name}: unerwarteter Inhalt {names}")
            fails += 1
        check(z.name + "/index.html", zf.read("index.html").decode("utf-8"))
        check(z.name + "/imsmanifest.xml", zf.read("imsmanifest.xml").decode("utf-8"))
    print(f"scorm/{z.name}: {z.stat().st_size / 1024:.0f} KB")
print("Größen- und Netzprüfung " + ("FEHLGESCHLAGEN" if fails else "bestanden."))
sys.exit(1 if fails else 0)
