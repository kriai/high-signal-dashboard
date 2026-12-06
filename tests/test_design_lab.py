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

    def test_static_build_writes_both_pages(self):
        with tempfile.TemporaryDirectory() as directory:
            output = Path(directory)
            build_static.build(output)
            lab = (output / 'lab.html').read_text()
            self.assertTrue((output / 'index.html').exists())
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


if __name__ == '__main__':
    unittest.main()
