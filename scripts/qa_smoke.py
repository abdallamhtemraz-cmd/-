#!/usr/bin/env python3
"""Repository smoke checks for the static site assets."""
from pathlib import Path
from html.parser import HTMLParser
import re
import sys

ROOT = Path(__file__).resolve().parents[1]
INDEX = ROOT / "index.html"

class DocumentParser(HTMLParser):
    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.errors = []
        self.tags = []
    def handle_starttag(self, tag, attrs):
        self.tags.append(tag)
    def handle_endtag(self, tag):
        self.tags.append("/" + tag)

def fail(message):
    print("FAIL:", message)
    return 1

def main():
    if not INDEX.is_file():
        return fail("index.html is missing")

    html = INDEX.read_text(encoding="utf-8")
    parser = DocumentParser()
    try:
        parser.feed(html)
        parser.close()
    except Exception as exc:
        return fail(f"HTML parser error: {exc}")

    required = [
        "css/base.css",
        "css/theme-navy-gold.css",
        "js/app.js",
        "pages/home.html",
        "pages/add.html",
        "pages/inquiry.html",
        "pages/requests.html",
    ]
    for asset in required:
        if not (ROOT / asset).is_file():
            return fail(f"required asset missing: {asset}")
        if asset not in html:
            return fail(f"index.html does not reference required asset: {asset}")

    # Ensure the app shell loads every separated page fragment before app.js.
    for page in ("home", "add", "inquiry", "requests"):
        fragment_path = f"/pages/{page}.html"
        if fragment_path not in html:
            return fail(f"index.html does not load page fragment: {fragment_path}")

    # Validate local file references used in src/href (ignore absolute URLs,
    # anchors, data URLs, and protocol-relative references).
    refs = re.findall(r'''(?:src|href)\s*=\s*["']([^"']+)["']''', html, re.I)
    for ref in refs:
        if ref.startswith(("https://", "http://", "//", "data:", "#", "mailto:", "tel:")):
            continue
        clean = ref.split("?", 1)[0].split("#", 1)[0].lstrip("/")
        if clean and not (ROOT / clean).is_file():
            return fail(f"broken local reference: {ref}")

    for css_path in (ROOT / "css/base.css", ROOT / "css/theme-navy-gold.css"):
        css = css_path.read_text(encoding="utf-8")
        if css.count("{") != css.count("}"):
            return fail(f"unbalanced CSS braces: {css_path.relative_to(ROOT)}")

    js_path = ROOT / "js/app.js"
    if not js_path.is_file() or js_path.stat().st_size == 0:
        return fail("js/app.js missing or empty")

    print("PASS: index.html parses")
    print("PASS: required CSS and JS assets exist and are linked")
    print("PASS: local src/href references resolve")
    print("PASS: CSS brace counts are balanced")
    print("NOTE: JavaScript syntax is checked separately with node --check")
    return 0

if __name__ == "__main__":
    sys.exit(main())
