"""The live reader wears the design system.

The reader is a React app in web/ (built by Vite into dist/). These guard the
seams between it and the design files it shares with /lab: a symbol it asks
for that is not in the sprite, a class it writes that no stylesheet styles,
the head that keeps dark mode from flashing, and the graphics it wraps.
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
SVG = '{http://www.w3.org/2000/svg}'


def source(pattern='**/*.ts*'):
    return '\n'.join(path.read_text() for path in sorted((WEB / 'src').glob(pattern)))


class LiveDesignTests(unittest.TestCase):
    def test_head_resolves_the_theme_before_paint(self):
        html = (WEB / 'index.html').read_text()
        head = html[:html.index('</head>')]
        self.assertIn("localStorage.getItem('hs.theme')", head)
        self.assertIn('prefers-color-scheme: dark', head)
        self.assertLess(head.index('dataset.theme'), head.index('fonts.googleapis.com/css2'))
        for family in ('Instrument+Serif', 'Newsreader', 'Geist', 'IBM+Plex+Mono'):
            self.assertIn(family, head)
        self.assertIn('class="hs-app"', html)
        self.assertIn('src="/src/main.tsx"', html)

    def test_reader_uses_only_symbols_that_exist(self):
        ids = {symbol.get('id') for symbol in
               ET.parse(ROOT / 'static' / 'symbols.svg').getroot().findall(f'{SVG}symbol')}
        code = source()
        used = set(re.findall(r'<Icon id="([a-z-]+)"', code))
        used |= set(re.findall(r"'((?:st|ui|cat)-[a-z-]+)'", code))
        used |= set(re.findall(r'symbols\.svg#([a-z-]+)', code))
        self.assertGreater(len(used), 15)
        self.assertEqual(used - ids, set())

    def test_reader_writes_only_classes_the_design_styles(self):
        css = (ROOT / 'static' / 'css' / 'components.css').read_text()
        css += ''.join(path.read_text() for path in (WEB / 'src' / 'styles').glob('*.css'))
        styled = set(re.findall(r'\.(hs-[a-z0-9_-]+)', css))
        written = set(re.findall(r'(?<![\w-])(hs-[a-z0-9_-]+)', source('**/*.tsx')))
        # Builders that add an ink or a kind by name, and hooks that are only
        # selectors or ids.
        written -= {'hs-ink-', 'hs-toast--', 'hs-preview__score--', 'hs-band--',
                    'hs-why__piece--', 'hs-why__item--', 'hs-srccard--'}
        hooks = {'hs-srow__main', 'hs-band--top', 'hs-band--worth', 'hs-band--rest',
                 'hs-band--day', 'hs-loading', 'hs-catindex__row--pinned', 'hs-sourcelist',
                 'hs-statuschip__text', 'hs-app'}
        self.assertEqual(written - styled - hooks, set())

    def test_tokens_keep_both_themes(self):
        tokens = (WEB / 'src' / 'styles' / 'tokens.css').read_text()
        self.assertIn("[data-theme='light']", tokens)
        self.assertIn("[data-theme='dark']", tokens)
        self.assertIn('@theme', tokens)
        # Every value the lab's copy defines, the reader's copy defines alike.
        lab = (ROOT / 'static' / 'css' / 'tokens.css').read_text()
        for name, value in re.findall(r'(--hs-(?:paper|sand|ink|muted|blue|orange|olive|char)[a-z-]*):\s*([^;]+);', lab):
            self.assertIn(f'{name}: {value};', tokens, name)

    def test_pictures_wrap_the_shared_graphics_and_never_touch_storage(self):
        pictures = (WEB / 'src' / 'gfx' / 'pictures.tsx').read_text()
        for target in re.findall(r"'@static/([^']+)'", pictures):
            self.assertTrue((ROOT / 'static' / target).is_file(), target)
        self.assertNotIn('localStorage', pictures)
        # The two heavy engines load on their own, after the page.
        self.assertIn("import('@static/js/gfx/band.js')", pictures)
        self.assertIn("import('@static/js/gfx/orb.js')", pictures)

    def test_the_old_reader_is_gone(self):
        for old in ('templates/index.html', 'static/js/dashboard.js', 'static/js/app-pictures.js'):
            self.assertFalse((ROOT / old).exists(), old)

    def test_flask_serves_the_built_reader(self):
        with tempfile.TemporaryDirectory() as directory:
            with patch.object(app, 'DIST', directory):
                result = app.app.test_client().get('/')
                self.assertEqual(result.status_code, 503)
                self.assertIn('npm run build', result.get_data(as_text=True))
                Path(directory, 'index.html').write_text('<div id="root"></div>')
                Path(directory, 'assets').mkdir()
                Path(directory, 'assets', 'index.js').write_text('1')
                client = app.app.test_client()
                self.assertIn('id="root"', client.get('/').get_data(as_text=True))
                self.assertEqual(client.get('/assets/index.js').status_code, 200)


if __name__ == '__main__':
    unittest.main()
