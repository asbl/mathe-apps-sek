#!/usr/bin/env python3
"""Baut die Lernapps: je App eine eigenständige HTML-Datei (dist/<datei>.html), optional ein SCORM-1.2-Paket.

    python3 build.py z0_demo            # eine App
    python3 build.py z0_demo --scorm    # zusätzlich dist/scorm/<datei>_scorm.zip
    python3 build.py --all [--scorm]    # alle Apps in apps/, dazu die Übersichtsseite dist/index.html
    python3 build.py --index            # nur die Übersichtsseite und die Sammel-ZIPs neu schreiben
    python3 build.py --handbuch         # Lehrerhandbuch (PDF, DOCX) nach dist/handbuch/, dann die Übersichtsseite (siehe handbuch.py)

Apps aus einem anderen Ordner (z. B. einer App-Sammlung in einem eigenen Repository):
    python3 build.py --apps ../mathe-apps/grundschule/apps --dist ../mathe-apps/dist --all
    --apps <ordner>   Ordner mit App-Ordnern, mehrfach möglich (sonst Umgebungsvariable LA_APPS, getrennt mit „:“, sonst apps/)
    --dist <ordner>   Ausgabeordner (sonst dist/)
    --web <adresse>   veröffentlichte Adresse für Direktlinks und QR-Codes (sonst WEB)

Nur Python-Standardbibliothek. Die fertige HTML-Datei läuft ohne Build-Umgebung (Doppelklick, offline).
Der Quelltext wird nicht minifiziert (Lesbarkeit für spätere Anpassungen ist wichtiger).
"""
import base64
import json
import os
import re
import sys
import zipfile
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parent
CORE, APPS, ASSETS, DIST = ROOT / "core", ROOT / "apps", ROOT / "assets", ROOT / "dist"
VERSION = "1.0"
WEB = "https://bingenberger.github.io/mathe_lernapps/"     # veröffentlichte Fassung: Ziel der Direktlinks und QR-Codes (core/link.js)
sys.modules.setdefault("build", sys.modules[__name__])   # handbuch.py („import build“) sieht dieselben Einstellungen wie der Aufruf

# Ordner mit App-Ordnern, durchsucht in dieser Reihenfolge: --apps, sonst LA_APPS, sonst apps/ dieses Repositorys.
APP_DIRS = [Path(p).resolve() for p in os.environ.get("LA_APPS", "").split(os.pathsep) if p] or [APPS]

# Reihenfolge ist wichtig: base zuerst, shell zuletzt.
CORE_MODULES = ["base", "rng", "speech", "storage", "profiles", "log", "engine", "feedback",
                "numpad", "inputs", "embed", "ansicht", "ext", "preset", "scorm", "learningview", "hefte", "recorder", "teacher", "lvui", "qr", "link", "shell"]

SIZE_TARGET, SIZE_LIMIT = 400 * 1024, 800 * 1024

IMSMANIFEST = """<?xml version="1.0" encoding="UTF-8"?>
<manifest identifier="{ident}" version="1.0"
  xmlns="http://www.imsproject.org/xsd/imscp_rootv1p1p2"
  xmlns:adlcp="http://www.adlnet.org/xsd/adlcp_rootv1p2"
  xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance"
  xsi:schemaLocation="http://www.imsproject.org/xsd/imscp_rootv1p1p2 imscp_rootv1p1p2.xsd http://www.imsglobal.org/xsd/imsmd_rootv1p2p1 imsmd_rootv1p2p1.xsd http://www.adlnet.org/xsd/adlcp_rootv1p2 adlcp_rootv1p2.xsd">
  <metadata>
    <schema>ADL SCORM</schema>
    <schemaversion>1.2</schemaversion>
  </metadata>
  <organizations default="ORG-{ident}">
    <organization identifier="ORG-{ident}">
      <title>{title}</title>
      <item identifier="ITEM-{ident}" identifierref="RES-{ident}" isvisible="true">
        <title>{title}</title>
      </item>
    </organization>
  </organizations>
  <resources>
    <resource identifier="RES-{ident}" type="webcontent" adlcp:scormtype="sco" href="index.html">
      <file href="index.html"/>
    </resource>
  </resources>
</manifest>
"""


def read(path: Path) -> str:
    return path.read_text(encoding="utf-8")


def b64(path: Path) -> str:
    return base64.b64encode(path.read_bytes()).decode("ascii")


def svg_inline(path: Path) -> str:
    """SVG-Datei für das Einbetten vorbereiten (ohne XML-Kopf, einzeilig)."""
    s = re.sub(r"<\?xml.*?\?>", "", read(path)).strip()
    return re.sub(r">\s+<", "><", s)


def js_json(obj) -> str:
    """JSON, das gefahrlos in einem <script>-Block stehen kann."""
    return json.dumps(obj, ensure_ascii=False, indent=1).replace("</", "<\\/")


def rel(path: Path) -> str:
    """Pfad für Ausgaben und Abschnittsmarken: relativ zu diesem Repository, sonst relativ zum Arbeitsordner."""
    path = Path(path).resolve()
    for base in (ROOT, Path.cwd()):
        if path.is_relative_to(base):
            return path.relative_to(base).as_posix()
    return str(path)


def all_app_dirs() -> list[Path]:
    """Alle App-Ordner aus APP_DIRS, sortiert nach Ordnername. Gleiche Ordnernamen, Kennungen oder Dateinamen
    in zwei Ordnern sind ein Fehler."""
    seen, out = {}, []
    for base in APP_DIRS:
        if not base.is_dir():
            raise SystemExit(f"Apps-Ordner fehlt: {base}")
        for adir in sorted(p for p in base.iterdir() if (p / "manifest.json").exists()):
            m = json.loads(read(adir / "manifest.json"))
            for key, val in (("Ordner", adir.name), ("Kennung", m.get("id")), ("Datei", m.get("file"))):
                if (key, val) in seen:
                    raise SystemExit(f"{key} {val!r} doppelt: {rel(seen[(key, val)])} und {rel(adir)}")
                seen[(key, val)] = adir
            out.append(adir)
    return sorted(out, key=lambda p: p.name)


def app_dir(app: str) -> Path:
    for base in APP_DIRS:
        if (base / app / "manifest.json").exists():
            return base / app
    raise SystemExit(f"App nicht gefunden: {app} (gesucht in {', '.join(rel(b) for b in APP_DIRS)})")


def ext_files(suffix: str) -> list[Path]:
    """Eingebaute Erweiterungen dieser Engine: core/erweiterungen/<name>.js, .css, .texts.json (in jede App, sortiert)."""
    d = CORE / "erweiterungen"
    return sorted(p for p in d.iterdir() if p.name.endswith(suffix) and not (suffix == ".js" and p.name.endswith(".texts.json"))) if d.is_dir() else []


def check_manifest(app: str, m: dict) -> None:
    need = ["id", "file", "title", "klassen", "leitidee", "components", "modes", "levels", "settings", "errorCodes", "competences"]
    missing = [k for k in need if k not in m]
    if missing:
        raise SystemExit(f"{app}/manifest.json: Felder fehlen: {', '.join(missing)}")
    mode_ids = {mo["id"] for mo in m["modes"]}
    for c in m["competences"]:
        for mo in c.get("modes", []):
            if mo not in mode_ids:
                raise SystemExit(f"{app}/manifest.json: Kompetenz {c['id']} nennt unbekannten Modus {mo}")


def check_modules() -> None:
    """Modulbeschreibungen (core/{components,erweiterungen}/<name>.modul.json): Dateien und benötigte Module müssen da sein.
    Die Stufenprüfung gegen die Apps macht der Container (VERTRAEGE.md); das hier schützt den Einzelbuild der Engine."""
    beschreibungen = sorted(CORE.glob("*/*.modul.json"))
    namen = {p.name[: -len(".modul.json")] for p in beschreibungen}
    for pfad in beschreibungen:
        modul = json.loads(read(pfad))
        for datei in modul.get("dateien", []):
            if not (CORE / datei).is_file():
                raise SystemExit(f"{rel(pfad)}: {datei} fehlt")
        for name in modul.get("braucht", {}):
            if name not in namen:
                raise SystemExit(f"{rel(pfad)}: benötigtes Modul {name} fehlt")
        platz = modul.get("platzKB")
        if platz is not None and (type(platz) is not int or platz < 0):
            raise SystemExit(f"{rel(pfad)}: platzKB muss eine ganze Zahl >= 0 sein (zusätzliches Größenkontingent für dist, siehe tests/check_dist.py)")


def platz_kontingent(manifest: dict) -> int:
    """Zusätzliche Bytes durch platzKB der eingebauten Komponenten (wie tests/check_dist.py)."""
    pfade = [CORE / "components" / f"{name}.modul.json" for name in manifest.get("components", [])]
    return 1024 * sum(json.loads(read(p)).get("platzKB", 0) for p in pfade if p.exists())


def app_teile(app: str, manifest: dict) -> list[Path]:
    """Apps, deren Übungen diese App mitbenutzt (manifest „teile“: Ordnernamen). Ihr Code und ihre Texte kommen in dieselbe
    Datei und stehen als LA.teile[<ordner>] = { app, texts } bereit. Eine Ebene: Teile binden selbst keine Teile ein."""
    teile = [app_dir(t) for t in manifest.get("teile", [])]
    for d in teile:
        m = json.loads(read(d / "manifest.json"))
        if d.name == app or m.get("teile"):
            raise SystemExit(f"{app}/manifest.json: {d.name} kann nicht eingebunden werden")
        fehlt = [c for c in m.get("components", []) if c not in manifest.get("components", [])]
        if fehlt:
            raise SystemExit(f"{app}/manifest.json: {d.name} braucht die Komponenten {', '.join(fehlt)}")
        for code, text in m.get("errorCodes", {}).items():      # Beschriftungen für die Auswertung der Lehrkraft
            manifest["errorCodes"].setdefault(code, text)
    return teile


def build_html(app: str, scorm: bool) -> tuple[dict, str]:
    check_modules()
    adir = app_dir(app)
    manifest = json.loads(read(adir / "manifest.json"))
    check_manifest(app, manifest)
    teile = app_teile(app, manifest)
    texts = json.loads(read(CORE / "texts.json"))
    for f in ext_files(".texts.json"):                  # Texte der eingebauten Erweiterungen (core/erweiterungen/)
        texts.update(json.loads(read(f)))
    app_texts = json.loads(read(adir / "texts.json"))
    clash = sorted(k for k in app_texts if k in texts)
    if clash:
        print(f"WARNUNG {app}: App-Texte überschreiben gemeinsame Texte: {', '.join(clash)}")
    texts.update(app_texts)

    mascots = {p.stem: svg_inline(p) for p in sorted((ASSETS / "svg").glob("*.svg"))}
    icons = {p.stem: svg_inline(p) for p in sorted((ASSETS / "svg" / "icons").glob("*.svg"))}
    all_hefte = json.loads(read(CORE / "hefte.json"))
    used = {r.split()[0] for c in manifest["competences"] for refs in c.get("hefte", {}).values() for r in refs}
    unknown = sorted(u for u in used if re.match(r"^F?K\d\.", u) and u not in all_hefte)
    if unknown:
        raise SystemExit(f"{app}/manifest.json: unbekannte Heft-Themen: {', '.join(unknown)} (core/hefte.json)")
    related = []
    for rid in manifest.get("related", []):                 # Q7: „Mehr dazu“ – Titel der Nachbar-Apps (Dateien im selben Ordner)
        rm = next((json.loads(read(f)) for f in sorted(d / "manifest.json" for d in all_app_dirs()) if json.loads(read(f))["id"] == rid), None)
        if rm is None:
            raise SystemExit(f"{app}/manifest.json: related nennt unbekannte App {rid}")
        related.append({"id": rm["id"], "file": rm["file"], "title": rm["title"], "subtitle": rm.get("subtitle", "")})
    symbole = {}                                            # Q3: nur freigegebene Bilder, die die App nennt (manifest „symbole“)
    if manifest.get("symbole"):
        sm = json.loads(read(ASSETS / "symbole" / "manifest.json"))
        total = 0
        for sid in manifest["symbole"]:
            e = sm.get(sid)
            if not e:
                raise SystemExit(f"{app}/manifest.json: Symbol {sid} fehlt in assets/symbole/manifest.json")
            if e.get("approved") is not True:
                print(f"HINWEIS {app}: Symbol {sid} ist noch nicht freigegeben – die App nutzt ihre eigene Zeichnung")
                continue
            f = ASSETS / "symbole" / e["file"]
            raw = f.read_bytes()
            if len(raw) > 15 * 1024:
                raise SystemExit(f"{app}: Symbol {sid} ist größer als 15 KB")
            total += len(raw)
            mime = "image/svg+xml" if f.suffix == ".svg" else "image/png"
            symbole[sid] = {"word": e["word"], "src": f"data:{mime};base64,{base64.b64encode(raw).decode()}", "changes": e.get("changes", []),
                            "attribution": e.get("attribution", "symbole.urff.app"), "mirror": e.get("mirror")}
        if total > 150 * 1024:
            raise SystemExit(f"{app}: Bilder zusammen {total // 1024} KB, erlaubt sind 150 KB")
    data = {
        "manifest": manifest,
        "related": related,
        "symbole": symbole,
        "hefte": {k: v for k, v in all_hefte.items() if k in used},
        "texts": texts,
        "assets": {"mascots": mascots, "icons": icons},
        **({"teile": {d.name: json.loads(read(d / "texts.json")) for d in teile}} if teile else {}),
        "build": {"version": VERSION, "date": date.today().isoformat(), "scorm": scorm, "web": WEB},
    }

    def module(path: Path) -> str:
        return f"/* ===== {rel(path)} ===== */\n{read(path).rstrip()}\n"

    core_js = "\n".join(module(CORE / f"{name}.js") for name in CORE_MODULES)
    for comp in manifest.get("components", []):          # nur die im Manifest gelisteten Komponenten
        cpath = CORE / "components" / f"{comp}.js"
        if not cpath.exists():
            raise SystemExit(f"{app}: Komponente {comp} fehlt ({rel(cpath)})")
        core_js += "\n" + module(cpath)
    for f in ext_files(".js"):                           # eingebaute Erweiterungen (core/ext.js), vor dem App-Code
        core_js += "\n" + module(f)

    css = read(CORE / "core.css")
    for comp in manifest.get("components", []):          # Gestaltung der Komponenten (falls vorhanden)
        ccss = CORE / "components" / f"{comp}.css"
        if ccss.exists():
            css += f"\n/* ===== core/components/{comp}.css ===== */\n" + read(ccss)
    for f in ext_files(".css"):
        css += f"\n/* ===== {rel(f)} ===== */\n" + read(f)
    for d in teile:
        if (d / "app.css").exists():
            css += f"\n/* ===== {rel(d / 'app.css')} ===== */\n" + read(d / "app.css")
    if (adir / "app.css").exists():
        css += f"\n/* ===== {rel(adir / 'app.css')} ===== */\n" + read(adir / "app.css")

    parts = {
        "__VERSION__": VERSION,
        "__TITLE__": manifest["title"],
        "__FONT400__": b64(ASSETS / "fonts" / "andika-400.woff2"),
        "__FONT700__": b64(ASSETS / "fonts" / "andika-700.woff2"),
        "__CSS__": css.rstrip(),
        "__DATA__": js_json(data),
        "__CORE_JS__": core_js.rstrip(),
        # optionale Datendatei der App (z. B. Sachsituationen) steht vor der App-Logik
        "__APP_JS__": "".join((module(d / "data.js") if (d / "data.js").exists() else "") + module(d / "app.js")
                              + f"(LA.teile = LA.teile || {{}})[{json.dumps(d.name)}] = {{ app: LA.app, texts: LA.data.teile[{json.dumps(d.name)}] }}; LA.app = null;\n" for d in teile)
                      + ((module(adir / "data.js").rstrip() + "\n") if (adir / "data.js").exists() else "") + module(adir / "app.js").rstrip(),
    }
    html = read(CORE / "template.html")
    # In einem Durchgang ersetzen, damit Platzhalter-Namen im eingesetzten Code nicht erneut ersetzt werden.
    html = re.sub("|".join(map(re.escape, parts)), lambda mo: parts[mo.group(0)], html)
    if re.search(r"</script", core_js + parts["__APP_JS__"], re.I):
        raise SystemExit(f"{app}: '</script' im JavaScript gefunden – bitte umschreiben.")
    return manifest, html


def write_texts(app: str) -> Path:
    """Alle Kindertexte als Liste ausgeben, damit eine Lehrkraft sie gegenlesen kann (T13.6)."""
    out = DIST / "texte" / f"{app}_kindertexte.txt"
    out.parent.mkdir(parents=True, exist_ok=True)
    lines = [f"Kindertexte der App {app} – bitte gegenlesen (Rechtschreibung, kurze Sätze, Du-Form, Fachwörter wie in den Heften).",
             "Platzhalter in {Klammern} werden von der App ersetzt.", ""]
    for title, path in (("App-Texte (%s)" % rel(app_dir(app) / "texts.json"), app_dir(app) / "texts.json"), ("Gemeinsame Texte aller Apps (core/texts.json)", CORE / "texts.json")):
        lines += [title, "-" * len(title)]
        for key, val in json.loads(read(path)).items():
            spoken = None
            if isinstance(val, dict):                      # Q2: { text, spoken } – Vorlese-Fassung für Nichtleser
                val, spoken = val.get("text"), val.get("spoken")
            for v in (val if isinstance(val, list) else [val]):
                lines.append(f"[{key}]  {v}")
            for v in (spoken if isinstance(spoken, list) else [spoken] if spoken else []):
                lines.append(f"[{key} · vorgelesen]  {v}")
        lines.append("")
    manifest = json.loads(read(app_dir(app) / "manifest.json"))
    lines += ["Titel im Manifest", "-----------------", f"[title]  {manifest['title']}", f"[subtitle]  {manifest.get('subtitle', '')}"]
    lines += [f"[modus {m['id']}]  {m['title']}" for m in manifest["modes"]]
    lines += [f"[stufe {l['id']}]  {l['title']}" for l in manifest["levels"]]
    out.write_text("\n".join(lines) + "\n", encoding="utf-8")
    return out


def build(app: str, scorm: bool) -> bool:
    manifest, html = build_html(app, scorm=False)
    DIST.mkdir(parents=True, exist_ok=True)
    out = DIST / manifest["file"]
    out.write_text(html, encoding="utf-8")
    size = out.stat().st_size
    extra = platz_kontingent(manifest)                    # große Module (z. B. mathfield) bringen eigenen Platz mit
    ziel, grenze = SIZE_TARGET + extra, SIZE_LIMIT + extra
    note = "" if size <= ziel else (f"  (über dem Ziel von {ziel // 1024} KB)" if size <= grenze else f"  FEHLER: über {grenze // 1024} KB")
    print(f"{rel(out)}  {size / 1024:.0f} KB{note}")
    print(f"{rel(write_texts(app))}")
    if scorm:
        _, shtml = build_html(app, scorm=True)
        zdir = DIST / "scorm"
        zdir.mkdir(exist_ok=True)
        zpath = zdir / (Path(manifest["file"]).stem + "_scorm.zip")
        ident = "GGS-LERNAPP-" + re.sub(r"[^A-Za-z0-9]", "", manifest["id"]).upper()
        title = manifest["title"].replace("&", "&amp;").replace("<", "&lt;")
        with zipfile.ZipFile(zpath, "w", zipfile.ZIP_DEFLATED) as z:
            for name, content in (("imsmanifest.xml", IMSMANIFEST.format(ident=ident, title=title)), ("index.html", shtml)):
                info = zipfile.ZipInfo(name, date_time=(2026, 1, 1, 0, 0, 0))     # feste Zeit: reproduzierbarer Build
                info.compress_type = zipfile.ZIP_DEFLATED
                info.external_attr = 0o644 << 16
                z.writestr(info, content)
        print(f"{rel(zpath)}  {zpath.stat().st_size / 1024:.0f} KB")
    return size <= grenze


AREAS = [("zahlen", "Zahlen und Operationen"), ("muster", "Muster und Strukturen"), ("groessen", "Größen und Messen"),
         ("raum", "Raum und Form"), ("daten", "Daten und Zufall")]


def zip_files(zpath: Path, files: list[Path]) -> None:
    """Sammel-ZIP mit fester Zeit (reproduzierbar). Bereits gepackte Dateien werden nur abgelegt."""
    zpath.parent.mkdir(parents=True, exist_ok=True)
    with zipfile.ZipFile(zpath, "w") as z:
        for f in files:
            info = zipfile.ZipInfo(f.name, date_time=(2026, 1, 1, 0, 0, 0))
            info.compress_type = zipfile.ZIP_STORED if f.suffix == ".zip" else zipfile.ZIP_DEFLATED
            info.external_attr = 0o644 << 16
            z.writestr(info, f.read_bytes())


# Lernapp-Regal (Z0): Bereiche der Kinderansicht. Zuordnung nach dem Kürzel, im Manifest überschreibbar ("regal": "geo").
KID_AREAS = [("zahl", "Zahlen"), ("rechnen", "Rechnen"), ("mal", "Mal und Geteilt"), ("geo", "Geometrie"), ("groessen", "Größen"), ("knobeln", "Knobeln")]
KID_AREA_BY_LETTER = {"a": "zahl", "b": "rechnen", "c": "mal", "d": "knobeln", "e": "groessen", "f": "geo", "g": "knobeln"}
LP_ALL = ["F", "S", "Fuchs"]


def heft_labels(m: dict, all_hefte: dict) -> list[str]:
    """Alle Heftverweise eines Manifests als Heftnummer mit Titel (wie core/hefte.js, ohne Seitenangabe), F- und Fuchs-Hefte eingeschlossen."""
    out = []
    for c in m.get("competences", []):
        for kind, refs in c.get("hefte", {}).items():
            for r in refs:
                t = all_hefte.get(r.split()[0])
                if not t:
                    continue
                nr = f"Fuchs K{t['klasse']}-{t['heft']}" if t.get("reihe") == "Fuchs" else f"K{t['klasse']}-{t['heft']}" + ("F" if kind == "F" else "")
                lab = f"{nr} „{t['titel']}“"
                if lab not in out:
                    out.append(lab)
    return out


def link_data(m: dict) -> list[dict]:
    """Übungsformen mit Stufen und Lernwegen für den Link-Generator (nur gültige Parameter, wie engine.levels)."""
    levels = m.get("levels", [])
    if any(l.get("order") is not None for l in levels):
        levels = [x[2] for x in sorted(((l["order"] if l.get("order") is not None else i), i, l) for i, l in enumerate(levels))]
    out = []
    for mo in m["modes"]:
        ls = [l for l in levels if l["id"] in mo["levels"]] if "levels" in mo else levels
        out.append({"id": mo["id"], "title": mo["title"], "profiles": mo.get("profiles", LP_ALL), "free": bool(mo.get("free")),
                    "partner": bool(mo.get("partner")), "levels": [{"id": l["id"], "title": l["title"]} for l in ls]})
    return out


def build_index() -> Path:
    """Übersichtsseite dist/index.html: alle gebauten Apps mit Filter, Start und Downloads (HTML, SCORM).
    Vorschaubilder kommen aus dist/vorschau/ (node tests/vorschau.js); ohne Bild zeigt die Karte das Kürzel.
    Die Handbuchtexte (apps/<app>/handbuch.md, handbuch/grundlagen.md) stehen bei jeder Karte zum Aufklappen."""
    import handbuch
    area_id = {title: aid for aid, title in AREAS}
    all_hefte = json.loads(read(CORE / "hefte.json"))
    apps, htmls, zips = [], [], []
    for adir in all_app_dirs():
        m = json.loads(read(adir / "manifest.json"))
        out = DIST / m["file"]
        if m.get("index") is False:                           # Demo-Apps stehen nicht in der Übersicht
            continue
        kid = m.get("regal") or KID_AREA_BY_LETTER.get(m["id"][0])
        if kid not in dict(KID_AREAS):
            raise SystemExit(f"{adir.name}: unbekannter Regal-Bereich {kid!r}")
        if not out.exists():                                  # noch nicht gebaut: im Regal ausgegraut, keine Karte zum Herunterladen
            apps.append({"code": m["id"].upper(), "title": m["title"], "subtitle": m.get("subtitle", ""), "klassen": m["klassen"],
                         "area": area_id.get(m["leitidee"], "zahlen"), "kid": kid, "file": m["file"], "present": False,
                         "hefte": heft_labels(m, all_hefte), "lp": [], "modes": [], "link": []})
            continue
        if m["leitidee"] not in area_id:
            raise SystemExit(f"{adir.name}: unbekannte Leitidee {m['leitidee']!r} (Übersichtsseite)")
        stem = Path(m["file"]).stem
        scorm, shot = DIST / "scorm" / f"{stem}_scorm.zip", DIST / "vorschau" / f"{stem}.jpg"
        modes = []
        for mo in m["modes"]:
            note = [n for n, on in (("Partnerspiel", mo.get("partner")), ("frei", mo.get("free") and not mo.get("partner")),
                                    ("nur Fuchs", mo.get("profiles") == ["Fuchs"])) if on]
            modes.append({"title": mo["title"], "note": ", ".join(note)})
        apps.append({
            "code": m["id"].upper(), "title": m["title"], "subtitle": m.get("subtitle", ""), "klassen": m["klassen"],
            "area": area_id[m["leitidee"]], "kid": kid, "file": m["file"], "present": True, "size": out.stat().st_size,
            "hefte": heft_labels(m, all_hefte), "lp": [p for p in LP_ALL if any(p in mo.get("profiles", LP_ALL) for mo in m["modes"])],
            "link": link_data(m),
            **({"settings": {k: v for k, v in m.get("settings", {}).items() if k in m.get("settingsInfo", {})}, "settingsInfo": m["settingsInfo"],
                "requiredSettings": m.get("requiredSettings", [])} if m.get("settingsInfo") else {}),      # Einstellungen der App für den Link-Generator
            "scorm": f"scorm/{scorm.name}" if scorm.exists() else None, "scormSize": scorm.stat().st_size if scorm.exists() else 0,
            "shot": f"vorschau/{shot.name}" if shot.exists() else None,
            "partner": any(mo.get("partner") for mo in m["modes"]), "modes": modes,
            "hb": handbuch.for_index(adir, m),
        })
        htmls.append(out)
        if scorm.exists():
            zips.append(scorm)
    bulk = []
    for name, label, files in (("mathe_lernapps_html.zip", "Alle Apps als HTML-Dateien", htmls), ("mathe_lernapps_scorm.zip", "Alle SCORM-Pakete", zips)):
        if files:
            zip_files(DIST / "pakete" / name, files)
            bulk.append({"file": f"pakete/{name}", "label": label, "size": (DIST / "pakete" / name).stat().st_size})
    data = {"areas": [{"id": aid, "title": title} for aid, title in AREAS if any(a["area"] == aid for a in apps if a["present"])], "apps": apps, "bulk": bulk,
            "kidAreas": [{"id": aid, "title": title} for aid, title in KID_AREAS], "web": WEB, "handbuch": handbuch.index_extra()}
    parts = {
        "__VERSION__": VERSION,
        "__DATE__": date.today().strftime("%d.%m.%Y"),
        "__FONT400__": b64(ASSETS / "fonts" / "andika-400.woff2"),
        "__FONT700__": b64(ASSETS / "fonts" / "andika-700.woff2"),
        "__OWL__": svg_inline(ASSETS / "svg" / "eule-grau.svg").replace(' role="img" aria-label="Eule"', ""),
        "__DATA__": js_json(data),
        "__QR__": read(CORE / "qr.js"),
        "__GEAR__": svg_inline(ASSETS / "svg" / "icons" / "gear.svg"),
        "__SPEAKER__": svg_inline(ASSETS / "svg" / "icons" / "speaker.svg"),
        "__QRICON__": svg_inline(ASSETS / "svg" / "icons" / "qr.svg"),
    }
    html = re.sub("|".join(map(re.escape, parts)), lambda mo: parts[mo.group(0)], read(CORE / "index_template.html"))
    out = DIST / "index.html"
    out.write_text(html, encoding="utf-8")
    missing = sum(1 for a in apps if a["present"] and not a["shot"])
    absent = [a["code"] for a in apps if not a["present"]]
    print(f"{rel(out)}  {out.stat().st_size / 1024:.0f} KB  ({len(apps) - len(absent)} Apps" + (f", ausgegraut: {', '.join(absent)}" if absent else "") + (f", {missing} ohne Vorschaubild – node tests/vorschau.js" if missing else "") + ")")
    return out


def build_baukasten() -> Path:
    """Kursbaukasten dist/baukasten.html (nur für Lehrkräfte): Übungen einer App mit fester Vorgabe als HTML, SCORM-Paket oder Link.
    Die Seite holt die fertige App-Datei per fetch von derselben Adresse und setzt die Vorgabe ein (core/baukasten/lib.js)."""
    all_hefte = json.loads(read(CORE / "hefte.json"))
    apps = []
    for adir in all_app_dirs():
        m = json.loads(read(adir / "manifest.json"))
        if m.get("index") is False or not (DIST / m["file"]).exists():
            continue
        modes = link_data(m)
        for mo, src in zip(modes, m["modes"]):
            if src.get("unlock"):
                mo["unlock"] = src["unlock"]
        apps.append({"id": m["id"], "code": m["id"].upper(), "file": m["file"], "title": m["title"], "subtitle": m.get("subtitle", ""),
                     "klassen": m["klassen"], "hefte": heft_labels(m, all_hefte), "modes": modes, "settings": m.get("settings", {}),
                     "settingsInfo": m.get("settingsInfo", {}), "requiredSettings": m.get("requiredSettings", [])})
    bdir = CORE / "baukasten"
    parts = {
        "__VERSION__": VERSION,
        "__FONT400__": b64(ASSETS / "fonts" / "andika-400.woff2"),
        "__FONT700__": b64(ASSETS / "fonts" / "andika-700.woff2"),
        "__OWL__": svg_inline(ASSETS / "svg" / "eule-grau.svg").replace(' role="img" aria-label="Eule"', ""),
        "__CSS__": read(bdir / "baukasten.css").rstrip(),
        "__DATA__": js_json({"apps": apps, "web": WEB}),
        "__LIB__": read(bdir / "lib.js").rstrip(),
        "__UI__": read(bdir / "ui.js").rstrip(),
    }
    if re.search(r"</script", parts["__LIB__"] + parts["__UI__"], re.I):
        raise SystemExit("core/baukasten: '</script' im JavaScript gefunden – als '<\\/script' schreiben.")
    html = re.sub("|".join(map(re.escape, parts)), lambda mo: parts[mo.group(0)], read(bdir / "template.html"))
    out = DIST / "baukasten.html"
    out.write_text(html, encoding="utf-8")
    print(f"{rel(out)}  {out.stat().st_size / 1024:.0f} KB  (Kursbaukasten, {len(apps)} Apps)")
    return out


def take_options(argv: list[str]) -> list[str]:
    """--apps (mehrfach), --dist und --web aus der Befehlszeile übernehmen; übrig bleiben Apps und Schalter."""
    global APP_DIRS, DIST, WEB
    rest, apps = [], []
    it = iter(argv)
    for a in it:
        key, eq, val = a.partition("=")
        if key in ("--apps", "--dist", "--web"):
            val = val if eq else next(it, "")
            if not val:
                raise SystemExit(f"{key} braucht einen Wert")
            if key == "--apps":
                apps.append(Path(val).resolve())
            elif key == "--dist":
                DIST = Path(val).resolve()
            else:
                WEB = val if val.endswith("/") else val + "/"
        else:
            rest.append(a)
    if apps:
        APP_DIRS = apps
    return rest


def main(argv: list[str]) -> int:
    argv = take_options(argv)
    flags = {a for a in argv if a.startswith("--")}
    names = [a for a in argv if not a.startswith("--")]
    unknown = flags - {"--scorm", "--all", "--index", "--handbuch"}
    if unknown:
        raise SystemExit(f"Unbekannte Option: {', '.join(sorted(unknown))}\n{__doc__}")
    if "--all" in flags:
        names = [p.name for p in all_app_dirs()]
    if not names and not flags & {"--index", "--handbuch"}:
        raise SystemExit(__doc__)
    ok = True
    for app in names:
        app_dir(app)                                      # bricht mit Meldung ab, wenn es die App nicht gibt
        ok = build(app, "--scorm" in flags) and ok
    if "--handbuch" in flags:
        import handbuch
        handbuch.build_handbook()
    if flags & {"--all", "--index", "--handbuch"}:
        build_index()
        build_baukasten()
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main(sys.argv[1:]))
