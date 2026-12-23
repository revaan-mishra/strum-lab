"""Synthetic fixtures only: verify public collection packing and privacy boundaries."""
import gzip
import importlib.util
import json
from pathlib import Path
import tempfile
import unittest

spec = importlib.util.spec_from_file_location('packer', Path(__file__).parents[1] / 'scripts/build-library.py')
packer = importlib.util.module_from_spec(spec)
spec.loader.exec_module(packer)


def chart(**changes):
    result = dict(id='synthetic-1', name='Practice One', by='Synthetic Artist', text='C/1 G/1', speed=90, unit=1, quality='Timed score', offsets=[-2, 0, 0, 0, 0, 0], tempos=[dict(tick=0, bpm=90, private='discard')])
    result.update(changes)
    return result


class PackingTests(unittest.TestCase):
    def test_allowlists_drop_private_unknown_fields(self):
        song = packer.sanitize(chart(sourceName='/home/person/private/song.gp5', importNotes='private@example.test', attachment={'secret': 'private'}, parts=[[dict(at=0, length=960, strings=[0], dir='p', private='discard')]]))
        self.assertFalse({'sourceName', 'importNotes', 'attachment'} & song.keys())
        self.assertEqual(song['tempos'], [dict(tick=0, bpm=90)])
        self.assertNotIn('private', song['parts'][0][0])
        self.assertEqual(song['offsets'], [-2, 0, 0, 0, 0, 0])

    def test_invalid_identifiers_and_private_content_fail_closed(self):
        for changes in [dict(id='../unsafe'), dict(by='private@example.test'), dict(text='/' + 'Users' + '/person/secret'), dict(offsets=[0]), dict(speed=float('nan'))]:
            with self.subTest(changes=list(changes)):
                with self.assertRaises(ValueError): packer.sanitize(chart(**changes))

    def test_reproducible_complete_small_shards(self):
        with tempfile.TemporaryDirectory() as root:
            root = Path(root)
            source = root / 'source.json.gz'
            songs = [chart(id=f'synthetic-{i}', text='C/1 G/1 ' * (i + 1)) for i in range(31)]
            source.write_bytes(gzip.compress(json.dumps(dict(format='SL2', songs=songs, private='discard')).encode()))
            first, second = root / 'first', root / 'second'
            packer.build(source, first, shard_count=3, max_bytes=1000)
            packer.build(source, second, shard_count=3, max_bytes=1000)
            self.assertEqual({p.name: p.read_bytes() for p in first.iterdir()}, {p.name: p.read_bytes() for p in second.iterdir()})
            index = json.loads(gzip.decompress((first / 'index.json.gz').read_bytes()))
            self.assertEqual(index['count'], 31)
            self.assertTrue(all(set(s) <= {'id', 'title', 'artist', 'quality', 'speed', 'capo', 'group', 'part', 'kind', 'tuning', 'level', 'bars', 'timed', 'shard'} for s in index['songs']))
            self.assertTrue(all('text' not in s for s in index['songs']))
            records = []
            for path in first.glob('[0-9][0-9].json.gz'):
                self.assertLessEqual(path.stat().st_size, 1000)
                self.assertEqual(path.read_bytes()[4:8], b'\0\0\0\0')
                records.extend(json.loads(gzip.decompress(path.read_bytes())))
            self.assertEqual(sorted(s['id'] for s in records), sorted(s['id'] for s in songs))
            by_id = {s['id']: s for s in songs}
            for row in index['songs']:
                self.assertEqual(row['artist'], by_id[row['id']]['by'])
                self.assertEqual(row['title'], by_id[row['id']]['name'])
            source.write_text(json.dumps(dict(songs=[chart(), chart()])))
            with self.assertRaises(ValueError): packer.build(source, root / 'duplicate')


if __name__ == '__main__': unittest.main()
