#!/usr/bin/env python3
"""Prüft die gebauten Dateien in dist/ (T13.5): Dateigröße und keine Netzwerkzugriffe im Quelltext.
Erlaubt sind nur Namespace-URIs (z. B. http://www.w3.org/2000/svg) und die veröffentlichte Adresse der Apps
(build.WEB: Ziel der Direktlinks und QR-Codes, wird nie geladen) sowie die Ziel-Origin von LearningView (postMessage, wird nie geladen)."""
import json
import re
import sys
import zipfile
from pathlib import Path

# python3 tests/check_dist.py [--dist <ordner>] [--web <adresse>]   (wie build.py: anderer Ausgabeordner, eigene Adresse)
_args = dict(zip(sys.argv[1::2], sys.argv[2::2]))
DIST = Path(_args["--dist"]).resolve() if "--dist" in _args else Path(__file__).resolve().parent.parent / "dist"
_WEB = re.escape(re.sub(r"^https?://", "", _args["--web"]).rstrip("/") + "/") + "|" if "--web" in _args else ""
TARGET, LIMIT = 400 * 1024, 800 * 1024
CORE = Path(__file__).resolve().parents[1] / "core"
# Modul-Platzkontingente: Komponenten deklarieren in <name>.modul.json optional "platzKB" (int >= 0);
# die in der gebauten Datei vorkommenden Modul-Marker heben Ziel und Obergrenze um die Summe an.
MODUL_PLATZ = {}
for _pfad in sorted((CORE / "components").glob("*.modul.json")):
    try:
        _modul = json.loads(_pfad.read_text(encoding="utf-8"))
    except ValueError:
        continue
    _platz = _modul.get("platzKB")
    if type(_platz) is int and _platz >= 0:
        MODUL_PLATZ[_pfad.name.removesuffix(".modul.json")] = _platz * 1024
# Seiten, die keine App sind und mit der Sammlung wachsen (Übersichtsseite), deklarieren ihr Kontingent in core/seiten.json.
SEITEN_PLATZ = {}
for _name, _seite in json.loads((CORE / "seiten.json").read_text(encoding="utf-8")).items():
    _platz = _seite.get("platzKB")
    if type(_platz) is not int or _platz < 0:
        sys.exit(f"core/seiten.json: platzKB von {_name} muss eine ganze Zahl >= 0 sein")
    SEITEN_PLATZ[_name] = _platz * 1024
KOMPONENTEN = re.compile(r"/\* ===== core/components/([a-z][a-z0-9._-]*)\.js ===== \*/")
ALLOWED = re.compile(r"https?://(" + _WEB + r"www\.w3\.org/|www\.imsproject\.org/xsd/|www\.adlnet\.org/xsd/|www\.imsglobal\.org/xsd/|bingenberger\.github\.io/mathe_lernapps/|symbole\.urff\.app|learningview\.org(?![/\w.])|creativecommons\.org/licenses/by/4\.0/)")
FORBIDDEN = [r"https?://", r"\bfetch\s*\(", r"XMLHttpRequest", r"\bWebSocket\b", r"\bEventSource\b", r"sendBeacon", r"\bimport\s*\(", r"<link\b", r"<script[^>]+\bsrc=", r"@import", r"url\(\s*(?!['\"]?data:)"]
fails = 0
ERWEITERUNGEN = Path(__file__).resolve().parents[1] / 'core' / 'erweiterungen'
NETZ_ABSCHNITTE = [f'/* ===== core/erweiterungen/{name} ===== */\n' +
                   (ERWEITERUNGEN / name).read_text(encoding='utf-8').rstrip()
                   for name in ('report.js', 'transport.web.js')]


def check(name: str, text: str) -> None:
    global fails
    for sec in NETZ_ABSCHNITTE:
        text = text.replace(sec, '', 1)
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


def grenze(name: str, size: int, text: str) -> None:
    """Prüft die Dateigröße gegen Ziel/Obergrenze, um die Kontingente (platzKB) von Modulen und Seiten angehoben."""
    global fails
    extra = SEITEN_PLATZ.get(name, 0) + sum(MODUL_PLATZ.get(m, 0) for m in KOMPONENTEN.findall(text))
    target, limit = TARGET + extra, LIMIT + extra
    state = "ok" if size <= target else (f"über dem Ziel {target // 1024} KB" if size <= limit else f"ÜBER DER OBERGRENZE {limit // 1024} KB")
    note = f" (+{extra // 1024} KB Kontingent)" if extra else ""
    print(f"{name}: {size / 1024:.0f} KB ({state}){note}")
    if size > limit:
        fails += 1


files = sorted(DIST.glob("*.html"))
if not files:
    sys.exit("Keine HTML-Dateien in dist/ – erst build.py ausführen.")
for f in files:
    text = f.read_text(encoding="utf-8")
    grenze(f.name, f.stat().st_size, text)
    check(f.name, text)
for z in sorted((DIST / "scorm").glob("*.zip")):
    with zipfile.ZipFile(z) as zf:
        names = sorted(zf.namelist())
        if names != ["imsmanifest.xml", "index.html"]:
            print(f"  ✘ {z.name}: unerwarteter Inhalt {names}")
            fails += 1
        _html = zf.read("index.html").decode("utf-8")
        grenze(z.name + "/index.html", len(_html.encode("utf-8")), _html)
        check(z.name + "/index.html", _html)
        check(z.name + "/imsmanifest.xml", zf.read("imsmanifest.xml").decode("utf-8"))
    print(f"scorm/{z.name}: {z.stat().st_size / 1024:.0f} KB")
print("Größen- und Netzprüfung " + ("FEHLGESCHLAGEN" if fails else "bestanden."))
sys.exit(1 if fails else 0)
