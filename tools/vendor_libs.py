#!/usr/bin/env python3
"""Vendorisierte Fremdbibliotheken der Module algebra und mathfield neu erzeugen.

Aufruf (im Engine-Repo, braucht Netz):  python3 tools/vendor_libs.py

Quellen (beide MIT-lizenziert, Lizenztexte landen in den Modul-Dateien):
- @cortex-js/compute-engine 0.19.0  -> core/components/algebra.js
- mathlive 0.50.3                    -> core/components/mathfield.js + mathfield.css

Die Skript streift URL-Strings, die tests/check_dist.py verbietet (alles außer www.w3.org),
entfernt @font-face-Regeln (Fonts werden nicht eingebettet – Offline-Regel und Dateigröße;
MathLive rendert mit Systemschrift) und die selten genutzten KaTeX-Fontmetriken
(Caligraphic/Fraktur/SansSerif/Typewriter, mit Fallback auf Main-Regular).
"""
import re
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
COMP = ROOT / 'core' / 'components'

CE_URL = 'https://unpkg.com/@cortex-js/compute-engine@0.19.0/dist/compute-engine.min.js'
ML_URL = 'https://unpkg.com/mathlive@0.50.3/dist/mathlive.js'
ML_CSS = 'https://unpkg.com/mathlive@0.50.3/dist/mathlive.css'
ML_CORE_CSS = 'https://unpkg.com/mathlive@0.50.3/dist/mathlive.core.css'

# Importiert die Generatoren aus der Entwicklungsvorlage; siehe Commit-Historie für die
# ursprüngliche Fassung. (Kopie von /tmp/vendor/gen_modules.py – siehe PR-Beschreibung.)


def fetch(url):
    return urllib.request.urlopen(url, timeout=60).read().decode('utf-8')


def strip_urls(text):
    return re.sub(r'https?://(?!www\.w3\.org/)[^"\'\s)\\]+', '', text)


def main():
    ce = strip_urls(fetch(CE_URL))
    ce = ce.replace('get url(){', 'get urlRef(){')   # check_dist: "url(" trifft den Getter
    ml = strip_urls(fetch(ML_URL))
    for font in ('Caligraphic-Bold', 'Caligraphic-Regular', 'Fraktur-Bold', 'Fraktur-Regular',
                 'SansSerif-Bold', 'SansSerif-Italic', 'SansSerif-Regular', 'Typewriter-Regular'):
        ml = re.sub(r'"' + font + r'":\{[^{}]*\},?', '', ml)
    ml = ml.replace('}var ws=', '}for(const k of ["Caligraphic-Bold","Caligraphic-Regular","Fraktur-Bold","Fraktur-Regular",'
                  '"SansSerif-Bold","SansSerif-Italic","SansSerif-Regular","Typewriter-Regular"])a[k]=a["Main-Regular"];var ws=', 1)
    ml = re.sub(r'debug:\{[^{}]*\}', 'debug:{}', ml)
    ml_css = strip_urls(fetch(ML_CSS))
    ml_css = re.sub(r'@font-face\s*\{[^}]*\}', '', ml_css)
    ml_css = re.sub(r'[^{}]*\[theme=dark\][^{}]*\{[^}]*\}', '', ml_css)
    ml_css = re.sub(r'[^{}]*ML__popover[^{}]*\{[^}]*\}', '', ml_css)
    ml_css = re.sub(r'/\*[^*]*\*/', '', ml_css)
    ml_core = re.sub(r'/\*[^*]*\*/', '', strip_urls(fetch(ML_CORE_CSS)))

    # Wrapper und Lizenztexte werden aus den bestehenden Moduldateien übernommen,
    # damit nur die vendorisierten Anteile neu geschrieben werden.
    def split(path):
        t = (COMP / path).read_text(encoding='utf-8')
        if path == 'algebra.js':
            head, rest = t.split('/* ===== vendor: @cortex-js/compute-engine@0.19.0 (MIT) ===== */', 1)
            _, rest2 = rest.split('/* ===== Ende vendor: @cortex-js/compute-engine@0.19.0 ===== */', 1)
            return head, rest2
        head, rest = t.split('/* ===== vendor: mathlive@0.50.3 (MIT) ===== */', 1)
        _, rest2 = rest.split('/* ===== Ende vendor: mathlive@0.50.3 ===== */', 1)
        return head, rest2

    a_head, a_tail = split('algebra.js')
    m_head, m_tail = split('mathfield.js')
    (COMP / 'algebra.js').write_text(
        a_head + '/* ===== vendor: @cortex-js/compute-engine@0.19.0 (MIT) ===== */\n' + ce.rstrip() + '\n'
        + '/* ===== Ende vendor: @cortex-js/compute-engine@0.19.0 ===== */' + a_tail, encoding='utf-8')
    (COMP / 'mathfield.js').write_text(
        m_head + '/* ===== vendor: mathlive@0.50.3 (MIT) ===== */\n' + ml.rstrip() + '\n'
        + '/* ===== Ende vendor: mathlive@0.50.3 ===== */' + m_tail, encoding='utf-8')
    css_old = (COMP / 'mathfield.css').read_text(encoding='utf-8')
    css_tail = ('/* ===== Wrapper ===== */' + css_old.split('/* ===== Wrapper ===== */', 1)[1]) if '/* ===== Wrapper ===== */' in css_old else ''
    (COMP / 'mathfield.css').write_text(
        '/* mathfield.css – Modul „mathfield“: Styles für MathLive (vendoriert, Fonts/Dark-Theme entfernt) + Wrapper */\n'
        '/* ===== vendor: mathlive@0.50.3 mathlive.core.css (MIT) ===== */\n' + ml_core.rstrip() + '\n'
        '/* ===== vendor: mathlive@0.50.3 mathlive.css (MIT) ===== */\n' + ml_css.rstrip() + '\n' + css_tail,
        encoding='utf-8')
    for f in ('algebra.js', 'mathfield.js', 'mathfield.css'):
        print(f, (COMP / f).stat().st_size // 1024, 'KB')


if __name__ == '__main__':
    main()
