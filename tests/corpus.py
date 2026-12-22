"""Owned synthetic text/PDF fixtures only; no private corpus is needed."""
import importlib.util
import json
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest
from unittest.mock import patch

spec = importlib.util.spec_from_file_location('corpus', Path(__file__).resolve().parents[1] / 'scripts/corpus.py')
corpus = importlib.util.module_from_spec(spec)
spec.loader.exec_module(corpus)

def pdf_bytes(pages):
    objects = ['<< /Type /Catalog /Pages 2 0 R >>', '']
    kids = []
    for text in pages:
        page = len(objects) + 1
        kids.append(f'{page} 0 R')
        objects.append(f'<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 << /Type /Font /Subtype /Type1 /BaseFont /Courier >> >> >> /Contents {page+1} 0 R >>')
        content = 'BT /F1 12 Tf 40 740 Td (' + text.replace('\\', '\\\\').replace('(', '\\(').replace(')', '\\)') + ') Tj ET'
        objects.append(f'<< /Length {len(content)} >>\nstream\n{content}\nendstream')
    objects[1] = f'<< /Type /Pages /Count {len(kids)} /Kids [{" ".join(kids)}] >>'
    data = b'%PDF-1.4\n'; offsets = [0]
    for i, obj in enumerate(objects, 1):
        offsets.append(len(data)); data += f'{i} 0 obj\n{obj}\nendobj\n'.encode()
    start = len(data)
    data += f'xref\n0 {len(offsets)}\n0000000000 65535 f \n'.encode()
    data += ''.join(f'{o:010d} 00000 n \n' for o in offsets[1:]).encode()
    return data + f'trailer << /Size {len(offsets)} /Root 1 0 R >>\nstartxref\n{start}\n%%EOF\n'.encode()

class CorpusTests(unittest.TestCase):
    def test_chords_and_bracketed_lyrics(self):
        chart, warnings = corpus.parse_text('Owned study\nC G Am F\n[C]Hello [G]world\n')
        self.assertEqual(chart.count('C G'), 2)
        self.assertTrue(warnings)

    def test_tabs(self):
        text = '\n'.join(['e|--0--12-|', 'B|--1-----|', 'G|--0-----|', 'D|--2-----|', 'A|--3-----|', 'E|--------|'])
        chart, _ = corpus.parse_text(text)
        self.assertIn('12', chart)
        if shutil.which('node'):
            song = {'name': 'Owned tab fixture', 'by': 'Test', 'text': chart, 'quality': 'Chord sketch', 'unit': 1, 'speed': 80}
            result = subprocess.run(['node', 'tests/corpus-parser.cjs'], input=json.dumps({'format': 'SL2', 'songs': [song]}), text=True, capture_output=True, cwd=corpus.ROOT)
            self.assertEqual(result.returncode, 0, result.stderr)
        for broken in [text.replace('12', '25'), text.replace('12', '1h'), '\n'.join(text.splitlines()[:5]), text.replace('B|', 'A|')]:
            with self.assertRaises(ValueError): corpus.parse_text(broken)

    def test_unsupported_and_image(self):
        for text in ['C C13 G', 'Scanned sheet', '']:
            with self.assertRaises(ValueError): corpus.parse_text(text)

    @unittest.skipUnless(shutil.which('pdftotext'), 'pdftotext not installed')
    def test_real_multipage_pdf_and_backup(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp); source = root / 'source'; source.mkdir()
            (source / 'nested').mkdir()
            pdf = pdf_bytes(['C G Am F', 'Dm G C C'])
            (source / 'owned.pdf').write_bytes(pdf)
            (source / 'nested/copy.PDF').write_bytes(pdf)
            (source / 'image.pdf').write_bytes(pdf_bytes(['']))
            report = corpus.convert(source, root / 'result')
            self.assertEqual(report['summary']['sketch-ready-for-review'], 1)
            self.assertEqual(report['summary']['duplicate-pdf'], 1)
            self.assertEqual(report['summary']['needs-review'], 1)
            backup = json.loads((root / 'result/Strum-Lab-Corpus.json').read_text())
            song = backup['songs'][0]
            self.assertIn('Dm G C C', song['text'])
            self.assertEqual(song['quality'], 'Chord sketch')
            self.assertNotIn('parts', song)
            self.assertEqual(next(r for r in report['files'] if r['status'] == 'sketch-ready-for-review')['pageRange'], [1, 2])
            if shutil.which('node'):
                result = subprocess.run(['node', 'tests/corpus-parser.cjs'], input=json.dumps(backup), text=True, capture_output=True, cwd=corpus.ROOT)
                self.assertEqual(result.returncode, 0, result.stderr)
            self.assertIn('placeholders', song['importNotes'])
            with self.assertRaises(ValueError): corpus.convert(source, root / 'result')

    def test_mixed_durations_and_unicode(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp); source = root / 'source'; source.mkdir()
            (source / 'Owned.pdf').write_bytes(b'owned fixture')
            text = 'F♯m G\n' + '\n'.join(['e|--0--|', 'B|-----|', 'G|-----|', 'D|-----|', 'A|-----|', 'E|-----|'])
            with patch.object(corpus, 'extract', return_value=text):
                corpus.convert(source, root / 'result')
            backup = json.loads((root / 'result/Strum-Lab-Corpus.json').read_text())
            song = backup['songs'][0]
            self.assertIn('F#m/4 G/4', song['text'])
            self.assertEqual(song['unit'], 0.5)
            song['expectedBeats'] = [4, 4, 0.5]
            if shutil.which('node'):
                result = subprocess.run(['node', 'tests/corpus-parser.cjs'], input=json.dumps(backup), text=True, capture_output=True, cwd=corpus.ROOT)
                self.assertEqual(result.returncode, 0, result.stderr)

    def test_metadata_titles_and_books(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp); source = root / 'source'; source.mkdir()
            for name in ['First', 'Second', 'Songbook', 'Tuning']:
                (source / (name + '.pdf')).write_bytes(name.encode())
            def extracted(path, ocr):
                if path.stem == 'Songbook': return 'C G Am F'
                if path.stem == 'Tuning': return 'Tuning: DADGAD\nC G Am F'
                return f'Title: {path.stem}\nArtist: Owned fixtures\nCapo: 2\nBPM: 96\nC G Am F'
            with patch.object(corpus, 'extract', side_effect=extracted):
                report = corpus.convert(source, root / 'result')
            songs = json.loads((root / 'result/Strum-Lab-Corpus.json').read_text())['songs']
            self.assertEqual(len(songs), 2)
            self.assertNotEqual(songs[0]['id'], songs[1]['id'])
            self.assertEqual(songs[0]['name'], 'First')
            self.assertEqual(songs[0]['by'], 'Owned fixtures')
            self.assertNotIn('sourceKey', songs[0])
            self.assertEqual(songs[0]['capo'], 2)
            self.assertEqual(songs[0]['speed'], 96)
            self.assertEqual(songs[0]['unit'], 4)
            self.assertEqual(report['summary']['needs-review'], 2)

    def test_chart_dedup_and_failures_are_reported(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp); source = root / 'source'; source.mkdir()
            (source / 'nested').mkdir()
            for name in ['a', 'nested/a', 'c']: (source / (name+'.pdf')).write_bytes(name.encode())
            with patch.object(corpus, 'extract', side_effect=['C G Am F', ValueError('broken'), 'C G Am F']):
                report = corpus.convert(source, root / 'result')
            self.assertEqual(report['summary']['duplicate-chart'], 1)
            self.assertEqual(report['summary']['needs-review'], 1)

if __name__ == '__main__': unittest.main()
