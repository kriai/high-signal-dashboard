"""The /lab specimen page and the design files it reads.

The lab is part of the Vite build (web/lab.html, web/src/lab). These guard
what it shows against the files the app uses: the sprite, the category
list, the generators, and the rule that trying things in the lab never
touches the real page's reading state.
"""
import os
import re
import tempfile
import unittest
import xml.etree.ElementTree as ET
from pathlib import Path
from unittest.mock import patch

with patch.dict(os.environ, {'FLASK_DEBUG': '1', 'BLOB_READ_WRITE_TOKEN': ''}):
    import app

ROOT = Path(__file__).resolve().parents[1]
WEB = ROOT / 'web'
LAB = WEB / 'src' / 'lab'
SVG = '{http://www.w3.org/2000/svg}'


def lab_source():
    return '\n'.join(path.read_text() for path in sorted(LAB.glob('*.tsx')))


class DesignLabTests(unittest.TestCase):
    def test_lab_pages_are_built_entries_and_not_indexed(self):
        for page, entry in (('lab.html', '/src/lab/main.tsx'), ('lab-screens.html', '/src/lab-screens.tsx')):
            html = (WEB / page).read_text()
            self.assertIn('noindex', html, page)
            self.assertIn(f'src="{entry}"', html, page)
            self.assertIn("localStorage.getItem('hs.theme')", html, page)
        config = (ROOT / 'vite.config.ts').read_text()
        for page in ('index.html', 'lab.html', 'lab-screens.html'):
            self.assertIn(f"'web/{page}'", config)

    def test_flask_serves_the_built_lab(self):
        with tempfile.TemporaryDirectory() as directory:
            with patch.object(app, 'DIST', directory):
                client = app.app.test_client()
                self.assertEqual(client.get('/lab').status_code, 503)
                Path(directory, 'lab.html').write_text('<div id="root"></div>')
                Path(directory, 'lab-screens.html').write_text('<div id="root"></div>')
                for path in ('/lab', '/lab-screens'):
                    with client.get(path) as page:
                        self.assertEqual(page.status_code, 200, path)

    def test_lab_has_every_section(self):
        source = lab_source()
        for section in ('direction', 'colour', 'type', 'symbols', 'shape', 'generators',
                        'motion', 'components', 'screens', 'orbs', 'beam'):
            self.assertIn(f"'{section}'", (LAB / 'Masthead.tsx').read_text(), section)
            self.assertIn(f'id="{section}"', source, section)

    def test_lab_and_screens_keep_reading_state_in_memory(self):
        """Trying the lab must not change the real page's read, hidden or
        pinned lists, which live in localStorage on the same origin."""
        for entry in (LAB / 'main.tsx', WEB / 'src' / 'lab-screens.tsx'):
            source = entry.read_text()
            self.assertIn('useMemoryStorage();', source, entry.name)
            self.assertLess(source.index('useMemoryStorage();'), source.index('startStore('), entry.name)
        self.assertNotIn('localStorage', lab_source())
        storage = (WEB / 'src' / 'lib' / 'storage.ts').read_text()
        self.assertIn('key !== KEYS.theme', storage)

    def test_symbol_set_is_one_grid(self):
        tree = ET.parse(ROOT / 'static' / 'symbols.svg')
        symbols = tree.getroot().findall(f'{SVG}symbol')
        self.assertGreaterEqual(len(symbols), 24)
        ids = [symbol.get('id') for symbol in symbols]
        self.assertEqual(len(ids), len(set(ids)))
        for symbol in symbols:
            self.assertEqual(symbol.get('viewBox'), '0 0 24 24', symbol.get('id'))
            self.assertRegex(symbol.get('id'), r'^(cat|ui|st|orn)-[a-z-]+$')
            self.assertIsNotNone(symbol.find(f'{SVG}title'), symbol.get('id'))

    def test_every_category_mark_exists(self):
        ids = {symbol.get('id') for symbol in
               ET.parse(ROOT / 'static' / 'symbols.svg').getroot().findall(f'{SVG}symbol')}
        source = (ROOT / 'static' / 'js' / 'design' / 'categories.js').read_text()
        marks = re.findall(r"symbol: '([^']+)'", source)
        self.assertGreaterEqual(len(marks), 13)
        for mark in marks:
            self.assertIn(mark, ids)
        inks = set(re.findall(r"ink: '([^']+)'", source))
        self.assertEqual(inks, {'orange', 'blue', 'olive', 'char'})

    def test_every_category_picture_is_a_line_generator(self):
        generators = (ROOT / 'static' / 'js' / 'gfx' / 'generators.js').read_text()
        defined = dict(re.findall(r"^  ([a-z]+): \{\n(?:.*\n)*?    family: '(line|dot)'", generators, re.M))
        self.assertEqual(len(defined), 13)
        source = (ROOT / 'static' / 'js' / 'design' / 'categories.js').read_text()
        used = re.findall(r"generator: '([^']+)'", source)
        self.assertGreaterEqual(len(used), 16)  # 15 categories and the fallback
        for name in used:
            self.assertEqual(defined.get(name), 'line', name)

    def test_graphics_modules_resolve(self):
        """Every relative import in the shared graphics points at a real file,
        and every graphics module the pages import has types."""
        static = ROOT / 'static'
        for module in sorted((static / 'js' / 'gfx').glob('*.js')):
            for target in re.findall(r"from '(\.[^']+)'", module.read_text()):
                self.assertTrue((module.parent / target).resolve().is_file(), f'{module.name}: {target}')
        pages = ''.join(path.read_text() for path in (WEB / 'src').rglob('*.ts*'))
        for target in set(re.findall(r"'@static/(js/[^']+\.js)'", pages)):
            self.assertTrue((static / target).is_file(), target)
            self.assertTrue((static / target.replace('.js', '.d.ts')).is_file(), target)
        for licence in ('paper-shaders/LICENSE', 'paper-shaders/NOTICE',
                        'thinking-orbs/LICENSE', 'thinking-orbs/NOTICE'):
            self.assertTrue((static / 'vendor' / licence).is_file(), licence)

    def test_symbol_sprite_matches_its_generator(self):
        """symbols.svg is generated; a hand edit would be lost on the next run."""
        import sys
        sys.path.insert(0, str(ROOT / 'scripts'))
        import design_symbols
        self.assertEqual(design_symbols.sprite(), (ROOT / 'static' / 'symbols.svg').read_text())

    def test_lab_uses_only_symbols_that_exist(self):
        ids = {symbol.get('id') for symbol in
               ET.parse(ROOT / 'static' / 'symbols.svg').getroot().findall(f'{SVG}symbol')}
        source = lab_source()
        used = set(re.findall(r'<Icon id="([a-z-]+)"', source))
        used |= set(re.findall(r'symbols\.svg#([a-z-]+)', source))
        self.assertGreater(len(used), 15)
        self.assertEqual(used - ids, set())

    def test_component_classes_are_prefixed(self):
        css = (WEB / 'src' / 'styles' / 'components.css').read_text()
        classes = set(re.findall(r'\.(-?[a-z][a-z0-9_-]*)', re.sub(r'/\*.*?\*/', '', css, flags=re.S)))
        self.assertTrue(classes)
        self.assertEqual({c for c in classes if not c.startswith('hs-')}, set())

    def test_the_old_lab_is_gone(self):
        for old in ('templates', 'scripts/build_static.py', 'static/css', 'static/js/design/render.js'):
            self.assertFalse((ROOT / old).exists(), old)
        self.assertEqual(sorted(p.name for p in (ROOT / 'static' / 'js').glob('lab*.js')), [])


if __name__ == '__main__':
    unittest.main()
