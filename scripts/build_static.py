#!/usr/bin/env python3
"""Add the /lab pages and static/ to the Cloudflare static assets.

The reader (/) is built by Vite into dist/ first (`npm run build` runs both).
The lab pages are still Flask templates until they are ported to React; this
renders them into dist/ beside the reader and copies static/, which they and
the reader's icon sprite use.
"""

from pathlib import Path
import re
import shutil


ROOT = Path(__file__).resolve().parents[1]
TEMPLATES = ROOT / 'templates'
STATIC = ROOT / 'static'
OUTPUT = ROOT / 'dist'
# Template -> file under dist. Workers Static Assets serves lab.html at /lab
# and lab-screens.html at /lab-screens. index.html is Vite's.
PAGES = {
    'lab.html': 'lab.html',
    'lab-screens.html': 'lab-screens.html',
}
ASSET_URL = re.compile(
    r"\{\{\s*url_for\(['\"]static['\"],\s*filename=['\"]([^'\"]+)['\"]\)\s*\}\}")


def render(template):
    html = (TEMPLATES / template).read_text()
    html, replacements = ASSET_URL.subn(lambda match: '/static/' + match.group(1), html)
    leftovers = re.findall(r'\{[{%].*?[}%]\}', html)
    if leftovers:
        raise RuntimeError(f'{template}: unresolved template expressions: '
                           + ', '.join(leftovers[:3]))
    if replacements == 0:
        raise RuntimeError(f'{template}: no static asset URLs were resolved')
    return html, replacements


def build(output=OUTPUT):
    output.mkdir(exist_ok=True)
    total = 0
    for template, target in PAGES.items():
        html, replacements = render(template)
        (output / target).write_text(html)
        total += replacements
    static = output / 'static'
    if static.exists():
        shutil.rmtree(static)
    shutil.copytree(STATIC, static)
    print(f'Built {len(PAGES)} pages in {output} and {total} asset URLs')


if __name__ == '__main__':
    build()
