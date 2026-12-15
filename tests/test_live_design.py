"""The live page wears the design system (phase 5 of the redesign).

These guard the seams between the template, dashboard.js and the design
files: an id the script looks up that the template lost, a class the script
writes that no stylesheet styles, a symbol that is not in the sprite.
"""
import os
import re
import unittest
import xml.etree.ElementTree as ET
from pathlib import Path
from unittest.mock import patch

with patch.dict(os.environ, {'FLASK_DEBUG': '1', 'BLOB_READ_WRITE_TOKEN': ''}):
    import app

ROOT = Path(__file__).resolve().parents[1]

SVG = '{http://www.w3.org/2000/svg}'
DASHBOARD = (ROOT / 'static' / 'js' / 'dashboard.js').read_text()
TEMPLATE = (ROOT / 'templates' / 'index.html').read_text()


class LiveDesignTests(unittest.TestCase):
    def test_page_loads_the_design_system_only(self):
        body = app.app.test_client().get('/').get_data(as_text=True)
        self.assertIn('/static/css/tokens.css', body)
        self.assertIn('/static/css/components.css', body)
        self.assertIn('/static/js/design/categories.js', body)
        self.assertIn('type="module" src="/static/js/app-pictures.js"', body)
        self.assertNotIn('app.css', body)
        self.assertNotIn('park.css', body)
        self.assertIn('class="hs-app"', body)
        # categories.js must be read before dashboard.js renders anything.
        self.assertLess(body.index('design/categories.js'), body.index('js/dashboard.js'))

    def test_every_element_the_script_looks_up_exists(self):
        block = re.search(r"var el = \{\};\s*\[(.*?)\]\.forEach", DASHBOARD, re.S).group(1)
        ids = re.findall(r"'([A-Za-z]+)'", block)
        self.assertGreater(len(ids), 40)
        for name in ids:
            self.assertIn(f'id="{name}"', TEMPLATE, name)

    def test_script_uses_only_symbols_that_exist(self):
        ids = {symbol.get('id') for symbol in
               ET.parse(ROOT / 'static' / 'symbols.svg').getroot().findall(f'{SVG}symbol')}
        used = set(re.findall(r"icon\('([a-z-]+)'", DASHBOARD))
        used |= set(re.findall(r"'(st-[a-z]+|ui-[a-z-]+)'", DASHBOARD))
        used |= set(re.findall(r"symbols\.svg'\) }}#([a-z-]+)", TEMPLATE))
        self.assertGreater(len(used), 15)
        self.assertEqual(used - ids, set())

    def test_script_writes_only_classes_the_design_styles(self):
        css = (ROOT / 'static' / 'css' / 'tokens.css').read_text()
        css += (ROOT / 'static' / 'css' / 'components.css').read_text()
        styled = set(re.findall(r'\.(hs-[a-z0-9_-]+)', css))
        written = set(re.findall(r'\b(hs-[a-z0-9_-]+)', DASHBOARD + TEMPLATE))
        # Builders that add an ink by name, and hooks that are only selectors.
        written -= {'hs-ink-', 'hs-toast--', 'hs-preview__score--', 'hs-band--',
                    'hs-why__piece--', 'hs-why__item--'}
        hooks = {'hs-srow__main', 'hs-band--top', 'hs-band--worth', 'hs-band--rest',
                 'hs-band--day', 'hs-loading', 'hs-catindex__row--pinned', 'hs-sourcelist',
                 'hs-statuschip__text'}
        self.assertEqual(written - styled - hooks, set())

    def test_no_markup_from_the_old_design_survives(self):
        for old in ('class="row', 'slant__shape', 'drawer__', 'btn btn--',
                    '#i-', "'.topic", 'class="card'):
            self.assertNotIn(old, DASHBOARD, msg=old)
            self.assertNotIn(old, TEMPLATE, msg=old)
        self.assertFalse((ROOT / 'static' / 'css' / 'app.css').exists())
        self.assertFalse((ROOT / 'static' / 'css' / 'park.css').exists())

    def test_pictures_module_resolves_and_never_touches_storage(self):
        module = ROOT / 'static' / 'js' / 'app-pictures.js'
        source = module.read_text()
        for target in re.findall(r"from '(\.[^']+)'", source):
            self.assertTrue((module.parent / target).resolve().is_file(), target)
        self.assertNotIn('localStorage', source)

    def test_reading_state_keys_are_unchanged(self):
        for key in ('hs.read', 'hs.hidden', 'hs.pinned', 'hs.theme', 'hs.view', 'hs.minScore'):
            self.assertIn(f"'{key}'", DASHBOARD, key)


if __name__ == '__main__':
    unittest.main()
