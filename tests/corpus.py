"""Owned synthetic PDFs only; no private collection is needed."""
import gzip
import importlib.util
import json
from pathlib import Path
import shutil
import subprocess
import tempfile
import unittest

import fitz

ROOT = Path(__file__).resolve().parents[1]
spec = importlib.util.spec_from_file_location('corpus', ROOT / 'scripts/corpus.py')
corpus = importlib.util.module_from_spec(spec)
spec.loader.exec_module(corpus)
import songbook  # noqa: E402


def pdf(path, *pages):
    path.parent.mkdir(parents=True, exist_ok=True)
    doc = fitz.open()
    for lines in pages:
        page = doc.new_page()
        for i, line in enumerate(lines):
            page.insert_text((50, 60 + 22 * i), line)
    doc.save(path)


def library(folder):
    return json.loads(gzip.decompress((folder / corpus.LIBRARY).read_bytes()))['songs']


class CorpusTests(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = Path(temp.name)

    def test_chord_sheets_duplicates_and_unreadable_files(self):
        source = self.root / 'source'
        sheet = [['Owned Study by Test Writer', 'Verse', 'C G Am F', 'Some words here', 'Chorus', 'F C G G x2'], ['Bridge', 'Dm Fmaj7 G7 C']]
        pdf(source / 'owned.pdf', *sheet)
        pdf(source / 'nested/copy.PDF', *sheet)
        pdf(source / 'words.pdf', ['Nothing to play here'])
        (source / 'empty.pdf').write_bytes(b'')
        (source / 'broken.pdf').write_bytes(b'not a pdf')
        report = corpus.convert(source, self.root / 'out', jobs=1)
        self.assertEqual(report['summary'], {'ready': 1, 'duplicate': 1, 'unread': 1, 'empty': 1, 'failed': 1, 'songs': 1, 'arrangements': 1})
        song, = library(self.root / 'out')
        self.assertEqual((song['name'], song['by'], song['kind'], song['bars']), ('Owned Study', 'Test Writer', 'Chords', 16))
        self.assertIn('[Bridge]\nDm/4', song['text'])
        self.assertEqual(sorted(p.name for p in (self.root / 'out').iterdir()), [corpus.LIBRARY, 'report.json'])
        if shutil.which('node'):
            result = subprocess.run(['node', 'scripts/check-library.cjs', str(self.root / 'out' / corpus.LIBRARY)], text=True, capture_output=True, cwd=ROOT)
            self.assertEqual(result.returncode, 0, result.stdout + result.stderr)
        # A second run replaces the library with the same songs and the same ids.
        corpus.convert(source, self.root / 'out', jobs=1)
        self.assertEqual(library(self.root / 'out'), [song])

    def test_names(self):
        self.assertEqual(corpus.from_filename('beatles_the-let_it_be'), ('Let It Be', 'The Beatles'))
        self.assertEqual(corpus.key('The Black Keys'), corpus.key('Black Keys, The'))
        self.assertEqual(corpus.section('A'), '[Part A]')
        self.assertEqual(corpus.section('Verse 1'), '[Verse 1]')

    def test_chord_shapes(self):
        known = corpus.app_shapes()
        self.assertEqual(corpus.chord_word('G', known), 'G')
        self.assertTrue(corpus.chord_word('Bbmaj9', known).startswith('{c:Bbmaj9}'))
        self.assertIsNone(corpus.shape_for('H9', {}, known))

    def test_songbook_rows(self):
        row = {'y': 0, 'pairs': False, 'bars': [(90, 0), (190, 0), (290, 0)], 'chords': [(100, 0, 'C'), (150, 0, 'G'), (200, 0, 'Am')]}
        bars, _ = songbook.split_row(row, 1)
        self.assertEqual([[n for n in b] for b in bars], [['C', 'G'], ['Am']])


class SetupTests(unittest.TestCase):
    def test_printed_tunings_and_capos(self):
        import pdf_tabs
        self.assertEqual(corpus.tuning('All guitars tuned down half a step (Eb Ab Db Gb Bb Eb)')[1], [-1] * 6)
        self.assertEqual(corpus.tuning('Tune to Open D (DADF#AD)')[1], [-2, 0, 0, -1, -2, -2])
        self.assertEqual(corpus.tuning('Dobro with Open G')[1], [-2, -2, 0, 0, 0, -2])
        self.assertEqual(corpus.tuning('Guitar Tuning - (6)Db, (5)Ab, (4)Db, (3)Gb, (2)Bb, (1)Eb')[1], [-3, -1, -1, -1, -1, -1])
        self.assertEqual(corpus.tuning('Open G tuning | Gtr 3. Standard tuning')[1], [0] * 6)
        for text, fret in [('Capo II', 2), ('capo 7 th fret', 7), ('Capo on fourth fret', 4), ('Capo at 8', 8), ('Play without capo', 0), ('Allow open B', 0)]:
            self.assertEqual(pdf_tabs.capo_fret(text), fret, text)

    def test_capo_goes_only_to_the_part_that_uses_it(self):
        low = '6:0 5:0 5:2 4:2 3:0 2:0 1:0 1:3 2:1 4:0 ' * 6
        high = ' '.join(f"{s}:{int(f) + 5}" for s, f in (n.split(':') for n in low.split()))
        parts = [{'text': low, 'capo': 5}, {'text': high, 'capo': 5}]
        corpus.settle_capo(parts)
        self.assertEqual([p['capo'] for p in parts], [5, 0])


if __name__ == '__main__':
    unittest.main()
