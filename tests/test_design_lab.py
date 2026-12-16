"""The /lab specimen page and the design files it reads."""
import os
import re
import tempfile
import unittest
import xml.etree.ElementTree as ET
from pathlib import Path
from unittest.mock import patch

with patch.dict(os.environ, {'FLASK_DEBUG': '1', 'BLOB_READ_WRITE_TOKEN': ''}):
    import app

import sys
ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
import build_static  # noqa: E402

SVG = '{http://www.w3.org/2000/svg}'


class DesignLabTests(unittest.TestCase):
    def test_lab_page_renders_from_flask(self):
        client = app.app.test_client()
        result = client.get('/lab')
        self.assertEqual(result.status_code, 200)
        body = result.get_data(as_text=True)
        self.assertIn('/static/css/tokens.css', body)
        self.assertIn('/static/symbols.svg', body)
        self.assertIn('noindex', body)

    def test_static_build_writes_the_lab_pages(self):
        with tempfile.TemporaryDirectory() as directory:
            output = Path(directory)
            build_static.build(output)
            lab = (output / 'lab.html').read_text()
            # The reader's index.html is Vite's; this build only adds the lab.
            self.assertFalse((output / 'index.html').exists())
            screens = (output / 'lab-screens.html').read_text()
            self.assertIn('/static/js/lab-screens.js', screens)
            self.assertIn('data-sprite="/static/symbols.svg"', lab)
            self.assertTrue((output / 'static' / 'symbols.svg').exists())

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

    def test_motion_modules_resolve(self):
        """Every relative import in the lab's modules points at a real file."""
        static = ROOT / 'static'
        modules = [static / 'js' / name for name in
                   ('lab-gfx.js', 'lab-components.js', 'lab-screens.js', 'lab-screens-frames.js', 'lab-orbs.js', 'lab-beam.js')]
        modules += [static / 'js' / 'design' / 'render.js', *sorted((static / 'js' / 'gfx').glob('*.js'))]
        for module in modules:
            for target in re.findall(r"from '(\.[^']+)'", module.read_text()):
                self.assertTrue((module.parent / target).resolve().is_file(), f'{module.name}: {target}')
        for licence in ('paper-shaders/LICENSE', 'paper-shaders/NOTICE',
                        'thinking-orbs/LICENSE', 'thinking-orbs/NOTICE'):
            self.assertTrue((static / 'vendor' / licence).is_file(), licence)

    def test_lab_loads_the_motion_module(self):
        body = app.app.test_client().get('/lab').get_data(as_text=True)
        self.assertIn('type="module" src="/static/js/lab-gfx.js"', body)
        self.assertIn('type="module" src="/static/js/lab-components.js"', body)
        self.assertIn('type="module" src="/static/js/lab-orbs.js"', body)
        self.assertIn('type="module" src="/static/js/lab-beam.js"', body)
        self.assertIn('/static/css/components.css', body)
        for anchor in ('id="generators"', 'id="motion"', 'id="components"', 'id="compSheet"', 'id="stillBtn"', 'id="orbs"', 'id="beam"'):
            self.assertIn(anchor, body)

    def test_symbol_sprite_matches_its_generator(self):
        """symbols.svg is generated; a hand edit would be lost on the next run."""
        import design_symbols
        self.assertEqual(design_symbols.sprite(), (ROOT / 'static' / 'symbols.svg').read_text())

    def test_components_use_only_symbols_that_exist(self):
        ids = {symbol.get('id') for symbol in
               ET.parse(ROOT / 'static' / 'symbols.svg').getroot().findall(f'{SVG}symbol')}
        source = (ROOT / 'static' / 'js' / 'design' / 'render.js').read_text()
        source += (ROOT / 'static' / 'js' / 'lab-components.js').read_text()
        used = set(re.findall(r"sym\('([a-z-]+)'", source))
        used |= set(re.findall(r"symbols\.svg'\) }}#([a-z-]+)", (ROOT / 'templates' / 'lab-screens.html').read_text()))
        self.assertGreater(len(used), 15)
        self.assertEqual(used - ids, set())

    def test_component_classes_are_prefixed(self):
        css = (ROOT / 'static' / 'css' / 'components.css').read_text()
        classes = set(re.findall(r'\.(-?[a-z][a-z0-9_-]*)', re.sub(r'/\*.*?\*/', '', css, flags=re.S)))
        self.assertTrue(classes)
        self.assertEqual({c for c in classes if not c.startswith('hs-')}, set())

    def test_screens_prototype_renders_from_flask(self):
        body = app.app.test_client().get('/lab-screens').get_data(as_text=True)
        self.assertIn('noindex', body)
        self.assertIn('/static/css/components.css', body)
        self.assertIn('type="module" src="/static/js/lab-screens.js"', body)
        for view in ('today', 'latest', 'topics', 'sources'):
            self.assertIn(f'data-view="{view}"', body)

    def test_screens_prototype_keeps_reading_state_in_memory(self):
        """Trying the prototype must not change the real page's read, hidden
        or pinned lists, which live in localStorage on the same origin."""
        source = (ROOT / 'static' / 'js' / 'lab-screens.js').read_text()
        writes = re.findall(r"localStorage\.setItem\('([^']+)'", source)
        self.assertEqual(set(writes), {'hs.theme'})


if __name__ == '__main__':
    unittest.main()
