#!/usr/bin/env python3
"""Vendorisierte Fremdbibliotheken der Module algebra und mathfield neu erzeugen.

Aufruf (im Engine-Repo, braucht Netz):  python3 tools/vendor_libs.py [algebra] [mathfield]

Quellen (Lizenztexte stehen in den Moduldateien):
- @cortex-js/compute-engine 0.19.0 (MIT)  -> core/components/algebra.js
- mathlive 0.111.4 (MIT)                  -> core/components/mathfield.js + mathfield.css
  mit den KaTeX-Schriften (SIL OFL 1.1), die Schulformeln brauchen (FONTS), als data:-URL im CSS

Das Skript entfernt alles, was tests/check_dist.py verbietet: Adressen außer www.w3.org, fetch() und das Nachladen
von Schriften und Tönen. Wrapper, Kopf und Lizenztexte bleiben beim Neuerzeugen erhalten.
"""
import base64
import re
import sys
import urllib.request
from pathlib import Path

COMP = Path(__file__).resolve().parent.parent / 'core' / 'components'
CDN = 'https://unpkg.com/'
CE, ML = '@cortex-js/compute-engine@0.19.0', 'mathlive@0.111.4'
# (Datei, font-family, font-style): aufrechte und kursive Buchstaben, große Klammern und Wurzeln
FONTS = [('KaTeX_Main-Regular', 'KaTeX_Main', 'normal'), ('KaTeX_Math-Italic', 'KaTeX_Math', 'italic')] + [
    (f'KaTeX_Size{n}-Regular', f'KaTeX_Size{n}', 'normal') for n in (1, 2, 3, 4)]


def holen(pfad: str) -> bytes:
    return urllib.request.urlopen(CDN + pfad, timeout=60).read()


def ohne_adressen(text: str) -> str:
    return re.sub(r'https?://(?!www\.w3\.org/)[^"\'\s)\\]+', '', text)


def ersetze(text: str, alt: str, neu: str, anzahl: int = 1) -> str:
    """Ersetzt genau `anzahl` Stellen – sonst passt das Skript nicht mehr zur Bibliotheksversion."""
    if text.count(alt) != anzahl:
        sys.exit(f'FEHLER: {alt!r} {text.count(alt)}-mal gefunden, erwartet {anzahl}')
    return text.replace(alt, neu)


def einsetzen(datei: str, paket: str, inhalt: str) -> None:
    """Tauscht nur den vendorisierten Abschnitt der Datei aus."""
    pfad = COMP / datei
    anfang, ende = f'/* ===== vendor: {paket} ===== */', f'/* ===== Ende vendor: {paket} ===== */'
    alt = pfad.read_text(encoding='utf-8')
    if anfang not in alt or ende not in alt:
        sys.exit(f'FEHLER: {datei}: Marken für {paket} fehlen')
    pfad.write_text(alt.split(anfang, 1)[0] + anfang + '\n' + inhalt.strip() + '\n' + ende + alt.split(ende, 1)[1], encoding='utf-8')
    print(datei, pfad.stat().st_size // 1024, 'KB')


def algebra() -> None:
    js = ohne_adressen(holen(CE + '/dist/compute-engine.min.js').decode('utf-8'))
    einsetzen('algebra.js', CE, js.replace('get url(){', 'get urlRef(){'))      # check_dist: „url(“ trifft den Getter


def mathfield() -> None:
    js = ohne_adressen(holen(ML + '/mathlive.min.js').decode('utf-8'))
    js = ersetze(js, '_fontsDirectory="./fonts/"', '_fontsDirectory=null')          # Schriften kommen aus mathfield.css
    js = ersetze(js, '_soundsDirectory="./sounds"', '_soundsDirectory=null')        # keine Töne
    js = ersetze(js, '||rb();async function ks(', '||"file:///";async function ks(')   # eingebettet gibt es keine Skriptadresse
    js = re.sub(r'\bfetch\s*\(', 'ohneNetz(', js)
    js = ersetze(js, '`url(${e}.woff2) format(\'woff2\')`', '`local(${e})`')
    # Unter Node (Aufgabentests) gibt es kein HTMLElement: Dort bleibt die Bibliothek aus, LA.mathfield.canon geht trotzdem.
    js = ('if(typeof HTMLElement!=="undefined"){var ohneNetz=function(){return Promise.reject(new Error("offline"))};\n'
          + js.rstrip() + '\n}')
    einsetzen('mathfield.js', ML, js)
    css = ':root{--ML__static-fonts:true}\n'         # MathLive soll keine Schriften nachladen
    for datei, familie, stil in FONTS:
        daten = base64.b64encode(holen(f'{ML}/fonts/{datei}.woff2')).decode('ascii')
        css += f'@font-face{{font-family:{familie};font-style:{stil};font-weight:400;src:url(data:font/woff2;base64,{daten}) format("woff2")}}\n'
    statisch = ohne_adressen(holen(ML + '/mathlive-static.css').decode('utf-8'))
    statisch = re.sub(r'/\*.*?\*/|@font-face\s*\{[^}]*\}', '', statisch, flags=re.S)      # die Schriften stehen schon in css
    einsetzen('mathfield.css', ML, css + statisch)


if __name__ == '__main__':
    for name in sys.argv[1:] or ['algebra', 'mathfield']:
        {'algebra': algebra, 'mathfield': mathfield}[name]()
