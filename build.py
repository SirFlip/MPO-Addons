#!/usr/bin/env python3
"""
MPO-Addons: baut aus den Quellen in ./src ein einzelnes Userscript
(Tampermonkey / Violentmonkey / Userscripts für Safari).

    python3 build.py            ->  dist/mpo-addons.user.js + dist/mpo-addons.meta.js
    python3 build.py --test     ->  test/build-test.user.js (mit Test-Hook, nicht ausliefern)

Braucht nur Python 3 (keine Pakete).

Aufbau des Ergebnisses:
  * Alles steckt in EINER Funktion -> gemeinsamer Scope für Kern und Module.
  * src/core/*.js liegt immer im Scope (MPO-Objekt: Log, Storage, Einstellungen, DOM-Helfer).
  * Fremdbibliotheken aus src/lib/ sind in Funktionen verpackt und werden erst
    ausgeführt, wenn eine Seite sie laut src/manifest.json braucht.
  * Bilder aus src/img/ und CSS aus src/css/ sind eingebettet (kein @require/@resource,
    damit es ohne Internetzugriff und auch in Safari/Userscripts läuft).
  * Der Dispatcher am Ende startet je nach URL die passenden Module und wertet
    die Regeln bei SPA-Navigation (URL-Wechsel ohne Neuladen) erneut aus.
"""
import base64
import json
import mimetypes
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parent
SRC = ROOT / "src"
DIST = ROOT / "dist"
NAME = "mpo-addons"

# Versionsnummer des Userscripts. Bei jedem Release hochzählen, sonst erkennen
# Tampermonkey/Userscripts kein Update.
VERSION = "0.2.0"

REPO = "SirFlip/MPO-Addons"
HOSTS = r"portal\.wrk\.at"

META = [
    ("name", "MPO-Addons"),
    ("namespace", "mpo.hannes"),
    ("version", VERSION),
    ("description", "Erweiterungen für das Portal des Wiener Roten Kreuzes (portal.wrk.at)."),
    ("author", "Hannes"),
    ("license", "MIT"),
    ("homepageURL", "https://github.com/%s" % REPO),
    ("supportURL", "https://github.com/%s/issues" % REPO),
    ("updateURL", "https://github.com/%s/releases/latest/download/%s.meta.js" % (REPO, NAME)),
    ("downloadURL", "https://github.com/%s/releases/latest/download/%s.user.js" % (REPO, NAME)),
    ("match", "https://portal.wrk.at/*"),
    ("run-at", "document-end"),
    ("grant", "GM.getValue"),
    ("grant", "GM.setValue"),
    ("grant", "GM.deleteValue"),
    ("grant", "GM_getValue"),
    ("grant", "GM_setValue"),
    ("grant", "GM_deleteValue"),
    ("grant", "GM_addStyle"),
    ("grant", "GM_registerMenuCommand"),
    ("grant", "unsafeWindow"),
]


def read(rel):
    text = (SRC / rel).read_text(encoding="utf-8-sig")
    return text.replace("\r\n", "\n")


def data_uri(path: Path):
    mime = mimetypes.guess_type(path.name)[0] or "application/octet-stream"
    data = path.read_bytes()
    if mime.startswith("image/svg") or mime.startswith("text/"):
        data = data.replace(b"\r\n", b"\n")  # gleiches Ergebnis auf Windows und Linux (CI)
    return "data:%s;base64,%s" % (mime, base64.b64encode(data).decode("ascii"))


def js_str(s):
    # JSON ist gültiges JS; U+2028/2029 sicherheitshalber escapen
    return json.dumps(s, ensure_ascii=False).replace("\u2028", "\\u2028").replace("\u2029", "\\u2029")


def match_to_regex(pattern):
    """Chrome-Match-Pattern (https://portal.wrk.at/kurse/*) -> Regex. Fertige Regexe (mit ^) bleiben unverändert."""
    if pattern.startswith("^"):
        return pattern
    m = re.match(r"^(\*|https?)://([^/]+)(/.*)$", pattern)
    if not m:
        raise SystemExit("Unbekanntes Match-Pattern: " + pattern)
    scheme, host, path = m.groups()
    scheme_re = "https?" if scheme == "*" else re.escape(scheme)
    host_re = HOSTS if host == "*" else re.escape(host)
    path_re = "".join(".*" if c == "*" else re.escape(c) for c in path)
    return "^" + scheme_re + "://" + host_re + path_re + "$"


def inline_css(rel):
    css = read(rel)
    css_dir = (SRC / rel).parent

    def repl(m):
        url = m.group(1).strip().strip("'\"")
        if url.startswith("data:"):
            return m.group(0)
        name = Path(url).name
        for cand in (css_dir / url, SRC / "img" / name):
            if cand.is_file():
                return 'url("%s")' % data_uri(cand)
        raise SystemExit("%s: Bild %s nicht gefunden" % (rel, url))

    return re.sub(r"url\(([^)]*)\)", repl, css)


def main():
    test_build = "--test" in sys.argv
    manifest = json.loads(read("manifest.json"))
    core = manifest["core"]
    libs = manifest.get("libs", {})          # Pfad -> Liste der Globals, die die Bibliothek anlegt
    exports = sorted({n for names in libs.values() for n in names})

    entries, lib_order, script_order, css_order = [], [], [], []
    for e in manifest["entries"]:
        entry = {"match_re": [match_to_regex(p) for p in e["match"]],
                 "libs": e.get("libs", []), "css": e.get("css", []), "scripts": e.get("scripts", [])}
        for f in entry["libs"]:
            if f not in libs:
                raise SystemExit("manifest.json: Bibliothek %s ist unter \"libs\" nicht eingetragen" % f)
        entries.append(entry)
        for f in entry["libs"]:
            if f not in lib_order:
                lib_order.append(f)
        for f in entry["scripts"]:
            if f not in script_order:
                script_order.append(f)
        for f in entry["css"]:
            if f not in css_order:
                css_order.append(f)

    for rel in core + lib_order + script_order + css_order:
        if not (SRC / rel).is_file():
            raise SystemExit("manifest.json: Datei fehlt: src/" + rel)

    # ---- Ressourcen -------------------------------------------------------
    res = {}
    img = SRC / "img"
    if img.is_dir():
        for p in sorted(img.iterdir()):
            if p.is_file():
                res["img/" + p.name] = data_uri(p)

    out = []
    w = out.append

    w("// ==UserScript==")
    for k, v in META:
        w("// @%-12s %s" % (k, v))
    w("// ==/UserScript==")
    header = "\n".join(out) + "\n"
    w("")
    w("// AUTOMATISCH ERZEUGT von build.py - nicht von Hand ändern, sondern die")
    w("// Quellen in src/ anpassen und neu bauen. Lizenz: MIT, siehe LICENSE im Repo.")
    w("// Eingebettete Bibliotheken unterliegen ihren jeweiligen Lizenzen (Header bleiben erhalten).")
    w("")
    w("(function () {")
    w("// kein 'use strict': eingebettete Bibliotheken würden es erben")
    w("var __VERSION = %s;" % js_str(VERSION))
    w("var __TEST = %s;" % ("true" if test_build else "false"))
    if exports:
        w("var " + ", ".join(exports) + ";")
    w("var __RES = {")
    w(",\n".join("  %s: %s" % (js_str(k), js_str(v)) for k, v in res.items()))
    w("};")

    # ---- Kern ----------------------------------------------------------------
    for f in core:
        w("\n// ===== " + f + " =====")
        w(read(f))

    # ---- CSS ---------------------------------------------------------------
    w("\nvar __CSS = {")
    w(",\n".join("  %s: %s" % (js_str(f), js_str(inline_css(f))) for f in css_order))
    w("};")

    # ---- Bibliotheken (lazy) -------------------------------------------------
    w("\nvar __LIBS = {};")
    for f in lib_order:
        names = libs[f]
        collect = "\n".join(
            "    try { __e[%s] = (typeof %s !== 'undefined' && %s) || window[%s]; } catch (_) {}" % (js_str(n), n, n, js_str(n))
            for n in names)
        w("\n// ===== " + f + " =====")
        w("__LIBS[%s] = function () {" % js_str(f))
        w("  var __e = {};")
        w("  (function () {")
        w(read(f))
        w("    ;")
        w(collect)
        w("  }).call(window);")
        w("  return __e;")
        w("};")
    adopt = "\n".join("  if (e[%s]) %s = e[%s];" % (js_str(n), n, js_str(n)) for n in exports)
    w("\nfunction __adopt(e) {\n" + adopt + "\n}")

    # ---- Module --------------------------------------------------------------
    w("\nvar __SCRIPTS = {};")
    for f in script_order:
        w("\n// ===== " + f + " =====")
        w("__SCRIPTS[%s] = function () {" % js_str(f))
        w(read(f))
        w("};")

    # ---- Dispatcher ----------------------------------------------------------
    w("\nvar __ENTRIES = [")
    lines = []
    for e in entries:
        lines.append("  { re: [%s], libs: %s, css: %s, scripts: %s }" % (
            ", ".join("new RegExp(%s, 'i')" % js_str(r) for r in e["match_re"]),
            json.dumps(e["libs"]), json.dumps(e["css"]), json.dumps(e["scripts"])))
    w(",\n".join(lines))
    w("];")
    w(read("core/dispatch.js"))
    if test_build:  # nur für test/*.js: Zugriff auf den inneren Scope
        w("if (typeof window.__MPO_ADDONS_TEST__ === 'function') window.__MPO_ADDONS_TEST__(function (n) { return eval(n); });")
    w("})();")

    out_path = ROOT / "test" / "build-test.user.js" if test_build else DIST / (NAME + ".user.js")
    out_path.parent.mkdir(exist_ok=True)
    # newline="\n": auch auf Windows LF schreiben, damit dist/ auf allen Plattformen identisch ist (CI-Prüfung)
    out_path.write_text("\n".join(out) + "\n", encoding="utf-8", newline="\n")
    if not test_build:
        meta_path = DIST / (NAME + ".meta.js")
        meta_path.write_text(header, encoding="utf-8", newline="\n")
        print("OK  %s  (nur Metadaten, fuer @updateURL)" % meta_path.relative_to(ROOT))
    print("OK  %s  (%.0f KB, Version %s)" % (out_path.relative_to(ROOT), out_path.stat().st_size / 1e3, VERSION))
    print("    %d Bibliotheken, %d Module, %d CSS, %d Ressourcen, %d Regeln"
          % (len(lib_order), len(script_order), len(css_order), len(res), len(entries)))
    return 0


if __name__ == "__main__":
    sys.exit(main())
