#!/usr/bin/env python3
"""Build the explicitly public song collection; never copy backup metadata.

Usage: python3 scripts/build-library.py SOURCE.json.gz [--output web/catalog]
The index contains discovery metadata only. Numbered gzip shards contain charts.
"""
import argparse
import gzip
import hashlib
import json
import math
import re
from pathlib import Path

FORMAT = 'strum-public-catalog-v1'
ID = re.compile(r'^[A-Za-z0-9_-]{1,100}$')
PRIVATE = re.compile(r'(?:[A-Za-z]:[\\/]|/(?:Users|home|workspace|mnt|Volumes)/|\\\\|[\w.+-]+@[\w.-]+\.[A-Za-z]{2,}|(?:api[_-]?key|password|secret|access[_-]?token)\s*[:=])', re.I)
STRINGS = {'id', 'name', 'by', 'text', 'quality', 'tuning', 'group', 'part', 'kind', 'level'}
NUMBERS = {'speed', 'unit', 'meter', 'denominator', 'pickup', 'capo', 'bars', 'timed'}
STRING_LISTS = {'patterns', 'chords', 'techs'}
NESTED = {'tempos': {'tick', 'bpm'}, 'signatures': {'tick', 'meter', 'denominator'}}


def number(value):
    return type(value) in (int, float) and math.isfinite(value)


def sanitize(song):
    if not isinstance(song, dict) or not isinstance(song.get('id'), str) or not ID.fullmatch(song['id']):
        raise ValueError('Invalid song ID')
    result = {}
    for key in STRINGS:
        if key in song:
            value = song[key]
            if not isinstance(value, str) or PRIVATE.search(value):
                raise ValueError('Invalid or private string in field ' + key)
            result[key] = value
    for key in ['name', 'by', 'text']:
        if not result.get(key, '').strip():
            raise ValueError('Missing required chart field ' + key)
    for key in NUMBERS:
        if key in song:
            if not number(song[key]):
                raise ValueError('Invalid number in field ' + key)
            result[key] = song[key]
    for key in ['speed', 'unit']:
        if key not in result or result[key] <= 0:
            raise ValueError('Missing or invalid ' + key)
    for key in STRING_LISTS:
        if key in song:
            value = song[key]
            if not isinstance(value, list) or any(not isinstance(x, str) or PRIVATE.search(x) for x in value):
                raise ValueError('Invalid string array ' + key)
            result[key] = value
    if 'offsets' in song:
        value = song['offsets']
        if not isinstance(value, list) or len(value) != 6 or any(not number(x) for x in value):
            raise ValueError('Invalid tuning offsets')
        result['offsets'] = value
    for key, allowed in NESTED.items():
        if key in song:
            value = song[key]
            if not isinstance(value, list) or any(not isinstance(x, dict) or not allowed.issubset(x) or any(not number(x[k]) for k in allowed) for x in value):
                raise ValueError('Invalid timing array ' + key)
            result[key] = [{k: x[k] for k in sorted(allowed)} for x in value]
    if 'parts' in song:
        if not isinstance(song['parts'], list):
            raise ValueError('Invalid parts')
        result['parts'] = []
        for line in song['parts']:
            if not isinstance(line, list):
                raise ValueError('Invalid part line')
            result_line = []
            for p in line:
                if not isinstance(p, dict) or not all(number(p.get(k)) for k in ['at', 'length']) or p.get('dir') not in ['d', 'u', 'x', 'p'] or not isinstance(p.get('strings'), list) or any(type(s) is not int or not 0 <= s <= 5 for s in p['strings']):
                    raise ValueError('Invalid part event')
                event = {k: p[k] for k in ['at', 'length', 'dir', 'strings']}
                if 'accent' in p:
                    if type(p['accent']) is not bool: raise ValueError('Invalid accent')
                    event['accent'] = p['accent']
                result_line.append(event)
            result['parts'].append(result_line)
    # sourceName, importNotes, links, attachments, and every unknown field are omitted.
    return result


def encoded(value):
    return json.dumps(value, ensure_ascii=False, sort_keys=True, separators=(',', ':'), allow_nan=False).encode('utf-8')


def compressed(songs):
    return gzip.compress(encoded(songs), compresslevel=9, mtime=0)


def build(source, output, shard_count=20, max_bytes=150000):
    raw = Path(source).read_bytes()
    data = json.loads(gzip.decompress(raw) if raw[:2] == b'\x1f\x8b' else raw)
    if not isinstance(data, dict) or not isinstance(data.get('songs'), list):
        raise ValueError('Expected a backup containing songs')
    songs = sorted((sanitize(s) for s in data['songs']), key=lambda s: s['id'])
    ids = [s['id'] for s in songs]
    if len(ids) != len(set(ids)): raise ValueError('Duplicate song IDs')
    chunks = [songs[i:i + max(1, math.ceil(len(songs) / shard_count))] for i in range(0, len(songs), max(1, math.ceil(len(songs) / shard_count)))]
    i = 0
    while i < len(chunks):
        if len(compressed(chunks[i])) > max_bytes:
            if len(chunks[i]) == 1: raise ValueError('Single chart exceeds shard limit')
            mid = len(chunks[i]) // 2
            chunks[i:i + 1] = [chunks[i][:mid], chunks[i][mid:]]
        else: i += 1
    output = Path(output)
    output.mkdir(parents=True, exist_ok=True)
    index, manifest, covered = [], [], []
    for i, chunk in enumerate(chunks):
        name = f'{i:02d}.json.gz'
        blob = compressed(chunk)
        (output / name).write_bytes(blob)
        manifest.append({'file': name, 'count': len(chunk), 'bytes': len(blob), 'sha256': hashlib.sha256(blob).hexdigest()})
        for song in chunk:
            entry = {k: song[k] for k in ['id', 'quality', 'speed', 'capo', 'group', 'part', 'kind', 'tuning', 'level', 'bars', 'timed'] if k in song}
            entry.update(title=song['name'], artist=song['by'], shard=name)
            index.append(entry)
            covered.append(song['id'])
    assert covered == ids
    for old in output.glob('*.json.gz'):
        if old.name not in {m['file'] for m in manifest} and re.fullmatch(r'\d+\.json\.gz', old.name): old.unlink()
    (output / 'index.json.gz').write_bytes(compressed({'format': FORMAT, 'count': len(songs), 'songs': index}))
    (output / 'index.json').unlink(missing_ok=True)
    summary = {'format': FORMAT, 'count': len(songs), 'sourceSha256': hashlib.sha256(raw).hexdigest(), 'sourceFormat': 'SL2' if data.get('format') == 'SL2' else 'song-backup', 'shards': manifest, 'privacy': {'policy': 'Explicit chart and discovery field allowlists; source filenames, import notes, links, unknown metadata and attachments excluded.', 'screenedStrings': 'Absolute local paths, email addresses, credential assignments', 'findings': 0}}
    (output / 'manifest.json').write_bytes(encoded(summary))
    return summary


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('source', type=Path)
    parser.add_argument('--output', type=Path, default=Path('web/catalog'))
    args = parser.parse_args()
    result = build(args.source, args.output)
    print(json.dumps({'songs': result['count'], 'shards': len(result['shards']), 'compressedBytes': sum(x['bytes'] for x in result['shards']), 'largestShardBytes': max((x['bytes'] for x in result['shards']), default=0), 'privacyFindings': 0}))
