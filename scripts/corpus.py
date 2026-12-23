#!/usr/bin/env python3
"""Turn a folder of guitar PDFs into one searchable Strum Lab library. Never uses a network."""
import argparse
import gzip
import hashlib
import json
import multiprocessing
import os
import re
import sys
import unicodedata
from collections import Counter, defaultdict
from fractions import Fraction as F
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
try:
    import pdf_tabs  # noqa: E402
except ImportError:
    sys.exit('PyMuPDF is needed to read PDFs. Install it with: python3 -m pip install pymupdf')

ROOT = Path(__file__).resolve().parents[1]
DEFAULT = Path.home() / 'Downloads/Guitar Tabs Corpus'
LIBRARY = 'Strum-Lab-Library.json.gz'
TICKS = 960
OPEN = {'C': 0, 'D': 2, 'E': 4, 'F': 5, 'G': 7, 'A': 9, 'B': 11}
STANDARD = [4, 9, 2, 7, 11, 4]


# ---------------------------------------------------------------- chord shapes
def app_shapes():
    source = (ROOT / 'web/music.js').read_text()
    source = source.split('const positions = {', 1)[1].split('\n  };', 1)[0]
    found = re.findall(r'^\s*(?:"([^"]+)"|([A-Za-z][A-Za-z0-9]*)):\s*\[\s*"([x\d]{6})"', source, re.M)
    return {a or b: [None if c == 'x' else int(c) for c in frets] for a, b, frets in found}


E_FORM = {'': [0, 2, 2, 1, 0, 0], 'm': [0, 2, 2, 0, 0, 0], '7': [0, 2, 0, 1, 0, 0], 'm7': [0, 2, 0, 0, 0, 0], 'maj7': [0, None, 1, 1, 0, None], '5': [0, 2, 2, None, None, None], 'sus4': [0, 2, 2, 2, 0, 0], '7sus4': [0, 2, 0, 2, 0, 0], '6': [0, None, 2, 1, 2, None], 'aug': [0, 3, 2, 1, 1, None], '9': [0, 2, 0, 1, 0, 2], 'm9': [0, 2, 0, 0, 0, 2], 'dim': [0, 1, 2, 0, None, None]}
A_FORM = {'': [None, 0, 2, 2, 2, 0], 'm': [None, 0, 2, 2, 1, 0], '7': [None, 0, 2, 0, 2, 0], 'm7': [None, 0, 2, 0, 1, 0], 'maj7': [None, 0, 2, 1, 2, 0], '5': [None, 0, 2, 2, None, None], 'sus4': [None, 0, 2, 2, 3, 0], 'sus2': [None, 0, 2, 2, 0, 0], '7sus4': [None, 0, 2, 0, 3, 0], '6': [None, 0, 2, 2, 2, 2], 'aug': [None, 0, 3, 2, 2, None], '9': [None, 0, -1, 0, 0, None], 'm9': [None, 0, -2, 0, 0, None], 'dim': [None, 0, 1, 2, 1, None], 'dim7': [None, 0, 1, -1, 1, None], 'm7b5': [None, 0, 1, 0, 1, None], 'add9': [None, 0, 2, 4, 2, 0], 'm6': [None, 0, 2, 2, 1, 2]}
SAME = {'maj': '', 'M': '', 'min': 'm', '-': 'm', 'M7': 'maj7', 'min7': 'm7', '+': 'aug', '+5': 'aug', '7+5': 'aug', '7#5': 'aug', 'sus': 'sus4', '°': 'dim', '°7': 'dim7', '2': 'add9', 'add2': 'add9', 'maj9': 'maj7', '13': '7', '11': '7sus4', '9sus4': '7sus4', '7sus2': 'sus2', 'm11': 'm7', '7#9': '7', '7b9': '7', '6/9': '6', '6add9': '6', 'no3rd': '5', 'no3': '5', 'type2': ''}


def shape_for(name, diagrams, known):
    """Prefer the PDF's own diagram, then an app shape, then a movable shape."""
    if name in diagrams:
        return diagrams[name]
    if name in known:
        return known[name]
    m = re.match(r'([A-G])([#b]?)([^/(]*)', name)
    if not m:
        return None
    root = (OPEN[m[1]] + {'#': 1, 'b': -1, '': 0}[m[2]]) % 12
    kind = SAME.get(m[3], m[3])
    if m[1] + m[2] + kind in known:
        return known[m[1] + m[2] + kind]
    if kind not in A_FORM and kind not in E_FORM:
        kind = 'm' if re.match(r'm(?!aj)', kind) else '7' if '7' in kind else ''
    options = []
    for table, base in ((E_FORM, 4), (A_FORM, 9)):
        if kind in table:
            fret = (root - base) % 12
            frets = [None if f is None else f + fret for f in table[kind]]
            if all(f is None or f >= 0 for f in frets):
                options.append((fret, frets))
            else:
                options.append((fret + 12, [None if f is None else f + 12 for f in frets]))
    return min(options, key=lambda o: o[0])[1] if options else None


# ---------------------------------------------------------------- titles and tuning
SMALL = {'a', 'an', 'and', 'as', 'at', 'by', 'for', 'in', 'of', 'on', 'or', 'the', 'to', 'with', 'from', 'n'}
KEEP = {'AC/DC', 'INXS', 'REM', 'R.E.M.', 'ZZ', 'U2', 'TNT', 'T.N.T.', 'BB', 'B.B.', 'SRV', 'II', 'III', 'IV', 'UFO', 'NIB', 'N.I.B.', 'D.O.A.', 'DOA', 'USA', 'KISS', 'P.O.D.', 'MXPX', 'J.J.', 'CCR', 'L.A.', 'A.D.I.D.A.S.'}


def tidy(text):
    text = re.sub(r'\s+', ' ', unicodedata.normalize('NFKC', text)).strip(' -_"“”')
    if not text or not (text.isupper() or text.islower()):
        return text
    words = []
    for i, word in enumerate(text.split(' ')):
        bare = word.strip('()[],."')
        if bare.upper() in KEEP:
            words.append(word.upper())
        elif i and bare.lower() in SMALL and not word.startswith('('):
            words.append(word.lower())
        else:
            low = word.lower()
            words.append(re.sub(r'^(\W*)(\w)|([-/&.(])(\w)', lambda m: (m[1] or '') + m[2].upper() if m[2] else m[3] + m[4].upper(), low))
    return ' '.join(words)


def key(text):
    text = unicodedata.normalize('NFKD', text).encode('ascii', 'ignore').decode().lower()
    return re.sub(r'[^a-z0-9]', '', re.sub(r'^the\s+|,?\s+the$|\(.*?\)|&|\band\b', ' ', text))


def from_filename(stem):
    stem = re.sub(r'\[\d+\]$|(?<=[a-z])[-_ ]?(?:ver)?\d$', '', stem)
    m = re.match(r'(.+?)\s+by\s+(.+)$', stem, re.I)
    if m:
        return m[1], m[2]
    m = re.match(r'(.+?)\s+-\s+(.+)$', stem)
    if m:
        return m[2], m[1]
    m = re.match(r'([a-z0-9_&.]+)-([a-z0-9_\'-]+)$', stem, re.I)
    if m and '_' in stem:
        artist = m[1].replace('_', ' ')
        words = artist.split()
        if words[-1] == 'the':
            artist = 'the ' + ' '.join(words[:-1])
        return tidy(m[2].replace('_', ' ').lower()), tidy(artist.lower())
    return tidy(stem.replace('_', ' ')), ''


# Pages in the collection that print no artist at all.
KNOWN = {'blackbird': 'The Beatles', 'braindamage': 'Pink Floyd', 'browneyedgirl': 'Van Morrison', 'knightsofcydonialive': 'Muse', 'youupsetmebaby': 'B.B. King'}


def names(info, stem):
    file_title, file_by = from_filename(stem)
    title, by = info.get('title') or '', info.get('by') or ''
    running = info.get('running') or ''
    m = re.match(r'(.+) - (.+)$', running)
    if m:
        title, by = m[1].strip(), m[2].strip()
    # A title cut off by the page edge is completed from the file name.
    if key(file_title).startswith(key(title)) and len(key(file_title)) > len(key(title)):
        title = file_title
    by = re.sub(r'\s*\((?:from|live|words).*$', '', by, flags=re.I)
    if re.search(r'strumming pattern', title, re.I):
        title = file_title
    title = tidy(title or file_title) or stem
    return title, tidy(by or file_by) or KNOWN.get(key(title), 'Unknown artist')


NOTE = r'[A-Ga-g][#b]?'


OPEN_NOTES = {'D': 'D A D F# A D', 'G': 'D G D G B D', 'E': 'E B E G# B E', 'A': 'E A E A C# E'}


def tuning(text):
    """Return (label, semitone offsets low to high) from the PDF's tuning note."""
    text = text.replace('½', '1/2').replace('♭', 'b').replace('♯', '#')
    # '(6)Eb(5)Bb(4)Eb...' numbers the strings from the thickest.
    text = re.sub(r'\(([1-6])\)\s*', ' ', text)
    first = text.split('|')[0] if re.search(r'gtr|guitar \d|acous|elec', text, re.I) else text
    for chunk in (first, text):
        for m in re.finditer(r'(?<![A-Za-z])(' + NOTE + r'(?:[ ,\-–]*' + NOTE + r'){5})(?![A-Za-z#])', chunk):
            notes = re.findall(NOTE, m[1])
            if len(notes) != 6:
                continue
            def away(names):
                return [(OPEN[n[0].upper()] + {'#': 1, 'b': -1, '': 0}[n[1:]] - base + 6) % 12 - 6 for n, base in zip(names, STANDARD)]
            offsets = away(notes)
            # Prints labelled 'high to low' are often still written low to high.
            if re.search(r'high to low', chunk, re.I) and sum(map(abs, away(notes[::-1]))) < sum(map(abs, offsets)):
                notes.reverse()
                offsets = away(notes)
            if all(-6 < o < 5 for o in offsets):
                return label(offsets, [n[0].upper() + n[1:] for n in notes]), offsets
    named = re.search(r'\bopen ([DGEA])\b', first, re.I)
    if named and not re.search(r'standard|\bopen [a-g] string', text, re.I):
        offsets = {'D': [-2, 0, 0, -1, -2, -2], 'G': [-2, -2, 0, 0, 0, -2], 'E': [0, 2, 2, 1, 0, 0], 'A': [0, 0, 2, 2, 2, 0]}[named[1].upper()]
        return label(offsets, OPEN_NOTES[named[1].upper()].split()), offsets
    drop = bool(re.search(r'\bdrop(?:ped)?[-" ]*d\b', first, re.I))
    step = 0
    m = re.search(r'\b(down|up)\b', first, re.I) or re.search(r'sounds?.*(higher|lower)', first, re.I)
    if m and re.search(r'step|1/2', first, re.I):
        size = 1 if re.search(r'1/2|half', first, re.I) else 4 if re.search(r'two whole', first, re.I) else 2
        step = size if m[1].lower() in ('up', 'higher') else -size
    offsets = [step - (2 if drop else 0)] + [step] * 5
    return label(offsets), offsets


def label(offsets, notes=None):
    if not any(offsets):
        return 'Standard'
    steps = {-1: 'Half-step down', -2: 'Whole step down', -3: '1½ steps down', -4: 'Two steps down', 1: 'Half-step up', 2: 'Whole step up'}
    if len(set(offsets)) == 1:
        return steps.get(offsets[0], f'{offsets[0]:+d} semitones')
    if len(set(offsets[1:])) == 1 and offsets[0] == offsets[1] - 2:
        return 'Drop D' if not offsets[1] else 'Drop D, ' + steps.get(offsets[1], f'{offsets[1]:+d} semitones').lower()
    if notes:
        return ' '.join(notes)
    return 'Custom'


def settle_capo(songs):
    """Give the capo only to the guitars that use it. Some prints write every part at real pitch."""
    capo = songs[0]['capo']
    if not capo:
        return
    # How often each of the twelve notes is played, as written.
    tally = []
    for song in songs:
        count = [0] * 12
        for s, f in re.findall(r'([1-6]):(\d+)', song['text']):
            count[(STANDARD[6 - int(s)] + int(f)) % 12] += 1
        size = sum(c * c for c in count) ** .5 or 1
        tally.append([c / size for c in count])
        notes = re.findall(r'[1-6]:(\d+)', song['text'])
        if len(notes) > 40 and notes.count('0') / len(notes) < .06:
            song['capo'] = 0

    def match(a, b, up):
        return sum(a[i] * b[(i + up) % 12] for i in range(12))

    for a, song in zip(tally, songs):
        for b in tally:
            # This part already sounds a capo higher than another one.
            if match(b, a, capo) > match(b, a, 0) + .15:
                song['capo'] = 0


# ---------------------------------------------------------------- order of bars
def flat_bars(systems):
    bars = []
    for sy in systems:
        lead = sy['staves'][0]['bars']
        marks, u = sy['marks'], sy['unit']
        rows = []
        for n, bar in enumerate(lead):
            staves = [st['bars'][n] if n < len(st['bars']) else None for st in sy['staves']]
            rows.append({'staves': staves, 'slash': [r['bars'][n] for r in sy['slash'] if n < len(r['bars'])], 'size': bar['size'], 'meter': bar['meter'], 'open': any(b and b['open'] for b in staves), 'close': any(b and b['close'] for b in staves), 'times': max([b.get('times', 2) for b in staves if b]), 'many': max([b.get('many', 1) for b in staves if b]) if not any(c['notes'] for b in staves if b for c in b['cols']) else 1, 'x0': bar['x0'], 'x1': bar['x1'], 'sections': [], 'chords': [], 'tempo': [], 'endings': None, 'flow': [], 'segno': False, 'coda': False, 'exact': all(b['exact'] for b in staves if b)})
        # A sliver holding only the clef is not a bar; keep its time signature.
        solid = []
        for r in rows:
            blank = not any(b and b['cols'] for b in r['staves']) and not any(b['cols'] for b in r['slash']) and r['many'] == 1
            if blank and r['x1'] - r['x0'] < 75 * u and not r['close']:
                r['next'] = True
                continue
            if solid == [] and r is not rows[0]:
                r['x0'] = rows[0]['x0']
            solid.append(r)
        rows = solid
        if not rows:
            continue
        for name in ('sections', 'chords', 'tempo', 'endings', 'flow'):
            for x, value in marks[name]:
                at = max((i for i, r in enumerate(rows) if r['x0'] - (24 if name in ('sections', 'tempo') else 8) * u <= x), default=0)
                if name == 'flow' and x < rows[at]['x0'] + 12 * u and at and re.search(r'D\.\s?[SC]|To', value):
                    at -= 1
                if name == 'endings':
                    rows[at]['endings'] = sorted(set((rows[at]['endings'] or []) + value))
                else:
                    rows[at][name].append((x, value))
        for name in ('segno', 'coda'):
            for x in marks[name]:
                at = max((i for i, r in enumerate(rows) if r['x0'] - 12 * u <= x), default=0)
                rows[at][name] = True
        bars.extend(rows)
    return bars


def play_order(bars, limit=900):
    """Expand repeats, numbered endings, D.S./D.C., coda and fine."""
    order, notes = [], set()
    start, turn, i = 0, 1, 0
    jumped, used, ending = False, set(), None
    group = {}
    opening = 0
    for n, b in enumerate(bars):
        if b['open']:
            opening = n
        if b['endings']:
            group[opening] = max(group.get(opening, 0), max(b['endings']))
    codas = [n for n, b in enumerate(bars) if b['coda']]
    after = {}
    while i < len(bars) and len(order) < limit:
        b = bars[i]
        if b['open'] and i != start:
            start, turn, ending = i, 1, None
        if b['endings']:
            if turn not in b['endings'] and not (jumped and max(b['endings']) == group.get(start)):
                j = i + 1
                while j < len(bars) and not bars[j]['endings'] and not bars[j - 1]['close'] and not bars[j]['open']:
                    j += 1
                if j < len(bars) and j - i < 24 and (bars[j]['endings'] or bars[j - 1]['close']):
                    i = j
                    continue
        order.append(i)
        text = ' '.join(t for _, t in b['flow'])
        if jumped and re.search(r'To\s|Da Coda', text):
            target = [c for c in codas if c > jumped - 1 and c > i]
            if target:
                i, start, turn, jumped = target[-1] if 'Dbl' in text else target[0], target[0], 1, False
                continue
            notes.add('coda')
        if jumped and re.search(r'\bFine\b', text) and 'al' not in text:
            break
        m = re.search(r'D\.\s?(S\.?\s?S|S|C)\.?', text)
        if m and i not in used and not (b['close'] and turn < max(b['times'], group.get(start, 0))):
            used.add(i)
            signs = [n for n, x in enumerate(bars[:i + 1]) if x['segno']]
            target = 0 if m[1] == 'C' else signs[-1 if len(m[1]) > 1 else 0] if signs else None
            if target is not None:
                jumped = i + 1
                i, start, turn = target, target, 1
                continue
            notes.add('segno')
        if b['close'] and not jumped or b['close'] and jumped and group.get(start):
            total = max(b['times'], group.get(start, 0))
            if turn < total and i - start < 200:
                turn += 1
                i = start
                continue
            start, turn = i + 1, 1
        i += 1
    return order, notes


# ---------------------------------------------------------------- events
def onsets(bar, size):
    """[(tick, notes{string: fret or None}, info)] for one staff bar."""
    out = []
    whole = round(size * TICKS)
    for t, c in zip(bar['times_at'], bar['cols']):
        at = min(round(t * TICKS), whole - 30)
        longest = max((i['n'] for i in c['items']), default=0)
        fresh = [n for n in c['notes'] if not n['held']]
        info = {'x': c['x'], 'tech': c.get('tech'), 'ring': c['ring'], 'palm': c['palm'], 'long': round(longest * TICKS), 'rest': bool(c['items']) and all(i['rest'] for i in c['items']) and not c['notes'], 'held': {n['s']: n['f'] for n in c['notes'] if n['held']}, 'grace': [(g['s'], g['f']) for g in c.get('grace', []) if g['f'] is not None]}
        out.append([at, {n['s']: n['f'] for n in fresh}, info])
    clean = []
    for row in out:
        if clean and row[0] - clean[-1][0] < 30:
            clean[-1][1].update(row[1])
            continue
        clean.append(row)
    return clean


def strum(tick, notes, grid):
    if len(notes) < 4 or max(notes) - min(notes) >= len(notes) + 1:
        return None
    return 'd' if round(tick / grid) % 2 == 0 else 'u'


def write_part(bars, order, pick, diagrams, known):
    """Build app chart text plus tempo and meter markers for one guitar part."""
    lines, words = [], []
    tempos, meters, used_chords, tech_seen = [], [], Counter(), Counter()
    tick, meter, last, sounding = 0, None, None, {}
    count, current, exact, total, high, section_open = 0, None, 0, 0, 0, None
    pending = None  # [notes, duration, techs, chord label]
    density = []

    def flush():
        nonlocal pending, count, words
        if not pending:
            return
        notes, length, techs, name = pending
        pending = None
        if length < 15:
            return
        # The app holds one step for at most 64 beats.
        while length > 48 * TICKS:
            words.append('-/32' if not notes else '+'.join(f'{6 - s}:{f}' for s, f in sorted(notes.items(), reverse=True)) + '/32')
            length -= 32 * TICKS
            notes, techs, count = {}, [], count + 1
        length = max(length, 30)
        body = '+'.join(f'{6 - s}:{f}' for s, f in sorted(notes.items(), reverse=True)) if notes else '-'
        beats = f'{length / TICKS:.5f}'.rstrip('0').rstrip('.')
        words.append((f'{{c:{name}}}' if name else '') + body + '/' + beats + ''.join('~' + t for t in techs))
        count += 1

    def newline():
        nonlocal words
        if words:
            lines.append(' '.join(words))
            words = []

    chord = None
    first_section = True
    for place, index in enumerate(order):
        b = bars[index]
        size = b['size']
        whole = round(size * TICKS)
        for _, name in b['sections'][-1:]:
            flush()
            newline()
            lines.append(section(name))
            first_section = False
        if first_section:
            lines.append('[Start]')
            first_section = False
        if b['meter'] != meter:
            meter = b['meter']
            meters.append({'tick': tick, 'meter': meter[0], 'denominator': meter[1]})
        for x, bpm in b['tempo'][:1]:
            if 30 <= bpm <= 260 and (not tempos or tempos[-1]['bpm'] != bpm):
                if tempos and tempos[-1]['tick'] == tick:
                    tempos.pop()
                tempos.append({'tick': tick, 'bpm': bpm})
        source, kind = pick(b)
        rows = []
        names_at = []
        if source and kind == 'slash':
            for t, c in zip(source['times_at'], source['cols']):
                name = [v for x, v in b['chords'] if x <= c['x'] + 7 * source['u']]
                chord = name[-1] if name else chord
                item = c['items'][0]
                shape = None if item['rest'] or not chord else shape_for(chord, diagrams, known)
                notes = {s: f for s, f in enumerate(shape) if f is not None and f <= 24} if shape else {}
                rows.append([min(round(t * TICKS), whole - 30), notes, {'x': c['x'], 'tech': 'mute' if item.get('mute') else None, 'ring': False, 'palm': False, 'long': 0, 'rest': item['rest'] or not notes, 'held': {}, 'grace': [], 'slash': True}])
                if notes and not item.get('mute'):
                    names_at.append((rows[-1][0], chord))
        elif source:
            rows = onsets(source, size)
            for x, name in b['chords']:
                near = [r for r in rows if r[2]['x'] >= x - 9]
                names_at.append((near[0][0] if near else max(0, min(whole - 30, round((x - b['x0']) / (b['x1'] - b['x0']) * whole))), name))
        if source and any(r[1] for r in rows):
            total += 1
            exact += bool(source['exact'])
        repeats = b['many'] if kind != 'slash' else 1
        if repeats > 1 or not rows:
            rows = []
            whole *= repeats
        if not rows or rows[0][0] > 0:
            if pending and pending[0]:
                flush()
            if pending is None:
                pending = [{}, 0, [], None]
                sounding = {}
            pending[1] += rows[0][0] if rows else whole
        fine = any(r[0] % 480 not in (0, 160, 320) for r in rows)
        for n, (at, notes, info) in enumerate(rows):
            end = rows[n + 1][0] if n + 1 < len(rows) else whole
            length = end - at
            name = None
            for when, value in names_at:
                if at <= when < end and value != current and value != 'N.C.':
                    name = current = value
            if name:
                used_chords[name] += 1
            muted = [s for s, f in notes.items() if f is None]
            played = {s: f for s, f in notes.items() if f is not None}
            for s, f in list(played.items()):
                if f > 24:
                    del played[s]
                    if s < 5 and f - (4 if s == 3 else 5) <= 24 and s + 1 not in played:
                        played[s + 1] = f - (4 if s == 3 else 5)
            dead = info['tech'] == 'mute' or (muted and not played)
            if dead and not played:
                played = {s: 0 for s in muted}
            if not played and info['held'] and any(sounding.get(s) != f for s, f in info['held'].items()):
                played = {s: f for s, f in info['held'].items() if f is not None and f <= 24}
            if not played:
                if info['rest'] or pending is None or not pending[0]:
                    if pending and pending[0] and not info['rest']:
                        pending[1] += length
                    elif pending and not pending[0]:
                        pending[1] += length
                    else:
                        flush()
                        pending = [{}, length, [], name]
                        sounding = {}
                else:
                    pending[1] += length
                continue
            flush()
            techs = []
            if dead:
                techs.append('mute')
            elif info['tech'] in ('legato', 'slide', 'bend'):
                techs.append(info['tech'])
            if info['palm']:
                techs.append('pm')
            if info['ring'] or info['long'] > length + 60:
                techs.append('ring')
            way = strum(tick + at, played, 240 if fine else 480)
            if way:
                techs.append(way)
            for t in techs:
                tech_seen[t] += 1
            graces = [(s, f) for s, f in info['grace'] if f <= 24]
            if graces and length >= 180:
                bite = min(120, length // 4)
                pending = [dict(graces), bite, ['legato'], name]
                flush()
                name = None
                length -= bite
            if graces:
                tech_seen['legato'] += 1
            pending = [played, length, techs, name]
            sounding = dict(played)
            high = max(high, max(played.values()))
            density.append((tick + at, len(played)))
        tick += whole
        if place % 1 == 0 and words and (place + 1) % 2 == 0:
            words.append('|')
        if len(words) > 40:
            newline()
    if pending and pending[0]:
        flush()
    newline()
    return {'text': '\n'.join(lines), 'tempos': tempos, 'meters': meters, 'events': count, 'ticks': tick, 'chords': [c for c, _ in used_chords.most_common(12)], 'techs': dict(tech_seen), 'exact': exact, 'total': total, 'high': high, 'onsets': density}


def trim(bars, order, pick):
    """Drop silent bars before the first and after the last played bar of a part."""
    def plays(i):
        source, kind = pick(bars[i])
        return bool(source) and (any(c['notes'] for c in source['cols']) if kind != 'slash' else any(not i['rest'] for c in source['cols'] for i in c['items']))
    live = [n for n, i in enumerate(order) if plays(i)]
    return order[max(0, live[0]):live[-1] + 1] if live else []


def level(part, bpm):
    """Easy, medium or hard from note rate, reach up the neck and techniques."""
    times = [t for t, _ in part['onsets']]
    if len(times) < 4:
        return 'Easier'
    rate = bpm * TICKS / 60
    windows = sorted(8 / max((b - a) / rate, .1) for a, b in zip(times, times[8:])) or [1]
    peak = windows[int(len(windows) * .9)]
    score = peak + (1.2 if part['high'] > 12 else 0) + min(1.5, part['techs'].get('bend', 0) / 20) + min(1, part['techs'].get('slide', 0) / 30)
    return 'Easier' if score < 4.6 else 'Intermediate' if score < 7.6 else 'Advanced'


# ---------------------------------------------------------------- one PDF
def typed_chart(doc):
    """Chord names typed over lyrics: keep chord order and section names."""
    known = app_shapes()
    out, bare, count = [], None, 0
    for page in doc:
        rows = defaultdict(list)
        for w in page.get_text('words'):
            rows[round(w[3])].append((w[0], w[4]))
        for y in sorted(rows):
            line = [t for _, t in sorted(rows[y])]
            head = ' '.join(line).strip(' :').lower()
            if re.fullmatch(r'(?:intro|verse|chorus|bridge|solo|outro|pre-?chorus|instrumental|interlude|ending)\s*\d*:?', head):
                bare = head.title()
                continue
            times = 1
            m = re.fullmatch(r'\(?x\s?(\d)\)?', line[-1], re.I) if line else None
            if m:
                times, line = int(m[1]), line[:-1]
            marks = [t.strip('()|,') for t in line]
            marks = [t for t in marks if t and not re.fullmatch(r'[-|/]+', t)]
            if not marks or not all(pdf_tabs.CHORD.match(t) or t == 'N.C.' for t in marks):
                continue
            words = [chord_word(t, known) + '/4' for t in marks if t != 'N.C.' and shape_for(t, {}, known)]
            if words:
                if bare or not out:
                    out.append(f'[{bare or "Start"}]')
                    bare = None
                out.append(' '.join(words * times))
                count += len(words) * times
    return '\n'.join(out), count


def section(name):
    """A section line the app cannot mistake for a chord."""
    name = re.sub(r'\s+', ' ', re.sub(r'[\[\]{}\n/]', ' ', name)).strip() or 'Section'
    return '[Part ' + name + ']' if re.fullmatch(r'[A-G](?:#|b)?\w{0,6}', name) and name.title() not in ('Bridge', 'Break', 'Coda', 'Ending', 'End', 'Chorus', 'Fade', 'Fine', 'Fill', 'Fills') else '[' + name + ']'


STRUM = 'd-du-udu'


def book_songs(path, source):
    """Every song of a scanned chord songbook."""
    import songbook
    known, out = app_shapes(), []
    for page in songbook.read_book(str(path)):
        lines, used, count = [], [], 0
        for label, bars in page['sections']:
            words = []
            for bar in bars:
                names_in = [n for n in bar if shape_for(n, {}, known)][:4]
                beats = {1: [4], 2: [2, 2], 3: [2, 1, 1], 4: [1, 1, 1, 1]}.get(len(names_in), [])
                for name, length in zip(names_in, beats):
                    words.append(chord_word(name, known) + f'/{length}')
                    used.append(name)
                count += bool(names_in)
            if words:
                lines.append(section(label))
                lines += [' '.join(words[i:i + 8]) for i in range(0, len(words), 8)]
        if count < 4:
            continue
        shapes = list(dict.fromkeys(used))
        out.append({'name': page['title'], 'by': page['by'], 'sourceName': source, 'text': '\n'.join(lines), 'speed': 84, 'unit': 1, 'meter': 4, 'capo': min(12, page['capo']), 'quality': 'Chord sketch', 'kind': 'Chords', 'level': 'Easier' if len(shapes) <= 5 else 'Intermediate', 'bars': count, 'chords': shapes[:12], 'patterns': [STRUM] * len(used), 'book': True, 'importNotes': 'Chords read from a scanned songbook page. The page gives no rhythm or tempo: the strum and 84 BPM are suggestions. Sections printed only as a riff are left out.'})
    return out


def chord_word(name, known):
    if name in known:
        return name
    shape = shape_for(name, {}, known)
    return f'{{c:{name}}}' + '+'.join(f'{6 - s}:{f}' for s, f in reversed(list(enumerate(shape))) if f is not None)


def read_song(path, name=None):
    """Return (songs, report row) for one PDF."""
    path = Path(path)
    row = {'source': name or path.name}
    if not path.stat().st_size:
        return [], {**row, 'status': 'empty', 'reason': 'The PDF file is 0 bytes.'}
    info, systems = pdf_tabs.read_pdf(str(path))
    title, by = names(info, path.stem)
    row.update(pages=info['pages'], title=title, by=by)
    known = app_shapes()
    base = {'name': title, 'by': by, 'sourceName': row['source']}
    stats = pdf_tabs.solve_bars(systems)
    bars = flat_bars(systems)
    if not (stats['exact'] + stats['est'] + stats['slash'] + stats['slash-est']):
        import fitz
        with fitz.open(path) as doc:
            text, count = typed_chart(doc)
            if not doc[0].get_text().strip():
                songs = book_songs(path, row['source'])
                if songs:
                    return songs, {**row, 'status': 'ready', 'parts': len(songs), 'book': True}
                return [], {**row, 'status': 'scan', 'reason': 'Pages are pictures. Reading them needs a Mac with the Xcode command line tools.'}
            head = doc[0].get_text().strip().splitlines()[0].strip()
        if not count:
            return [], {**row, 'status': 'unread', 'reason': 'No tab staff or chord lines found.'}
        m = re.match(r'(.{2,60}?) by (.{2,60})$', head)
        if m:
            base['name'], base['by'] = tidy(m[1]), tidy(m[2])
        song = {**base, 'text': text, 'speed': 80, 'unit': 1, 'meter': 4, 'quality': 'Chord sketch', 'kind': 'Chords', 'level': 'Easier', 'bars': count, 'chords': list(dict.fromkeys(a or b for a, b in re.findall(r'\{c:([^}]+)\}|(?<!\S)([A-G][^/\s{]*)/', text)))[:12], 'patterns': [STRUM] * count, 'importNotes': 'Chord names typed over lyrics. The chart gives no rhythm, so each chord lasts one bar with a suggested strum.'}
        return [song], {**row, 'status': 'ready', 'parts': 1, 'exact': 0, 'bars': count}
    order, lost = play_order(bars)
    bass = any(len(st['tab']['ys']) == 4 for sy in systems for st in sy['staves'])
    width = max(len(b['staves']) for b in bars)

    def has(bar):
        return bar and any(c['notes'] for c in bar['cols'])

    def staff(n):
        def pick(b):
            own = b['staves'][n] if n < len(b['staves']) else None
            if has(own):
                return own, 'tab'
            for other in b['staves']:
                if has(other):
                    return other, 'tab'
            if n == 0 and b['slash'] and b['slash'][0]['cols']:
                return b['slash'][0], 'slash'
            return own or b['staves'][0], 'tab'
        return pick

    def rhythm(b):
        if b['slash'] and b['slash'][0]['cols']:
            return b['slash'][0], 'slash'
        return staff(0)(b)

    picks = []
    for n in range(width):
        own = sum(1 for b in bars if n < len(b['staves']) and has(b['staves'][n]))
        if n == 0 or own >= 4:
            picks.append((staff(n), 'Tab'))
    strummed = sum(1 for b in bars if b['slash'] and b['slash'][0]['cols'])
    if strummed >= 4:
        picks.append((rhythm, 'Rhythm'))
    tune, offsets = tuning(info['tuning'])
    if not any(offsets) and info.get('setup') and not re.search(r'standard', info['tuning'], re.I):
        tune, offsets = tuning(info['setup'])
    if not info['capo'] and not any(offsets):
        info['capo'] = info.get('printed_capo', 0)
    songs, seen = [], set()
    for pick, kind in picks:
        part = write_part(bars, trim(bars, order, pick), pick, info.get('shapes', {}), known)
        if not part['total'] or part['text'] in seen:
            continue
        seen.add(part['text'])
        if part['events'] > 6000:
            part = write_part(bars, trim(bars, list(range(len(bars))), pick), pick, info.get('shapes', {}), known)
            lost.add('long')
        tempos = part['tempos']
        speed = tempos[0]['bpm'] if tempos else 90
        first = part['meters'][0]
        song = {**base, 'text': part['text'], 'speed': speed, 'unit': 1, 'meter': first['meter'], 'denominator': first['denominator'], 'quality': 'Timed score', 'tuning': tune, 'capo': min(12, info['capo']), 'level': level(part, speed), 'kind': 'Bass' if bass else kind, 'bars': part['total'], 'timed': round(100 * part['exact'] / part['total']), 'chords': part['chords'], 'techs': [t for t in ('bend', 'slide', 'legato', 'pm') if part['techs'].get(t, 0) > 2]}
        if any(offsets) and tune != 'Drop D':
            song['offsets'] = offsets
        later = [t for t in tempos if t['tick'] and t['tick'] < part['ticks']]
        if later:
            song['tempos'] = later
        if len(part['meters']) > 1:
            song['signatures'] = [m for m in part['meters'][1:] if m['tick'] < part['ticks']]
        size0 = bars[order[0]]['size']
        if order and any(b and b.get('pickup') for b in bars[order[0]]['staves']) and trim(bars, order, pick)[0] == order[0]:
            song['pickup'] = round(size0 * TICKS)
        notes = ['Read from your PDF.']
        off = 100 - song['timed']
        if off:
            notes.append(f'{off}% of bars have estimated note lengths.')
        if not tempos:
            notes.append('No tempo is printed, so it starts at 90 BPM.')
        if kind == 'Rhythm':
            notes.append('Chord shapes come from the diagrams on the page, or a standard shape when none is drawn.')
        if bass:
            notes.append('Bass line shown on the four low guitar strings, one octave up.')
        if part['techs'].get('d') or part['techs'].get('u'):
            notes.append('Strum directions follow the beat; they are not printed.')
        if lost:
            notes.append('Some repeat or coda marks could not be followed; check the order of sections.')
        song['importNotes'] = ' '.join(notes)
        songs.append(song)
    if not songs:
        return [], {**row, 'status': 'unread', 'reason': 'A tab staff was found, but no notes on it.'}
    settle_capo(songs)
    labels = Counter()
    for song in songs:
        labels[song['kind']] += 1
        song['part'] = 'Rhythm guitar' if song['kind'] == 'Rhythm' else 'Bass' if bass else f'Guitar {labels[song["kind"]]}'
    row.update(status='ready', parts=len(songs), bars=songs[0]['bars'], exact=songs[0]['timed'], order=sorted(lost))
    return songs, row


def _job(args):
    path, name = args
    try:
        return read_song(path, name)
    except Exception as error:
        return [], {'source': name, 'status': 'failed', 'reason': f'{type(error).__name__}: {error}'}


def convert(folder, output, jobs=None, progress=None):
    folder, output = Path(folder).expanduser().resolve(), Path(output).expanduser().resolve()
    if not folder.is_dir():
        raise ValueError('Folder not found: ' + str(folder))
    pdfs = sorted((p for p in folder.rglob('*') if p.is_file() and p.suffix.lower() == '.pdf' and output not in p.parents), key=lambda p: str(p).casefold())
    work = [(str(p), str(p.relative_to(folder))) for p in pdfs]
    results = []
    if jobs == 1 or len(work) < 4:
        results = [_job(w) for w in work]
    else:
        with multiprocessing.get_context('spawn').Pool(jobs or max(1, (os.cpu_count() or 2) - 1)) as pool:
            for n, result in enumerate(pool.imap(_job, work, chunksize=4), 1):
                results.append(result)
                if progress and (n % 50 == 0 or n == len(work)):
                    progress(n, len(work))
    # Agree on one spelling per artist, then drop charts that are note-for-note repeats.
    spelling = defaultdict(Counter)
    for songs, _ in results:
        for song in songs:
            spelling[key(song['by'])][song['by']] += 1
    library, seen, report = [], {}, []
    for songs, row in results:
        report.append(row)
        kept = []
        for song in songs:
            song['by'] = spelling[key(song['by'])].most_common(1)[0][0]
            mark = hashlib.sha256((key(song['name']) + song['text']).encode()).hexdigest()
            if mark in seen:
                row.setdefault('duplicateOf', seen[mark])
                continue
            seen[mark] = row['source']
            song['id'] = 'pdf-' + mark[:20]
            kept.append(song)
        if songs and not kept:
            row['status'] = 'duplicate'
        for song in kept:
            song['group'] = song['id'] if song.pop('book', False) else kept[0]['id']
            if len(kept) == 1 and song['part'] == 'Guitar 1' if 'part' in song else False:
                del song['part']
        library.extend(kept)
    library.sort(key=lambda s: (key(s['name']), key(s['by']), s.get('part', '')))
    output.mkdir(parents=True, exist_ok=True)
    raw = json.dumps({'format': 'SL2', 'library': 1, 'songs': library}, ensure_ascii=False, separators=(',', ':')).encode()
    temp = output / (LIBRARY + '.tmp')
    temp.write_bytes(gzip.compress(raw, 6, mtime=0))
    temp.replace(output / LIBRARY)
    summary = dict(Counter(r['status'] for r in report))
    summary.update(songs=len({s['group'] for s in library}), arrangements=len(library))
    result = {'source': str(folder), 'summary': summary, 'library': LIBRARY, 'files': report}
    (output / 'report.json').write_text(json.dumps(result, indent=1, ensure_ascii=False) + '\n')
    return result


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('folder', nargs='?', default=str(DEFAULT), help='Folder of PDFs (default: ~/Downloads/Guitar Tabs Corpus)')
    parser.add_argument('--output', help='Where to write the library (default: a folder beside the PDFs)')
    parser.add_argument('--jobs', type=int, help='Parallel workers')
    args = parser.parse_args()
    folder = Path(args.folder).expanduser()
    output = args.output or str(folder.parent / (folder.name + ' - Strum Lab Import'))
    try:
        result = convert(folder, output, args.jobs, lambda n, total: print(f'{n} of {total} PDFs read', flush=True))
    except (OSError, ValueError) as error:
        parser.exit(1, str(error) + '\n')
    print(json.dumps(result['summary'], indent=2))
    for row in result['files']:
        if row['status'] not in ('ready', 'duplicate'):
            print(f"Not converted: {row['source']}. {row.get('reason', '')}")
    print('Library file:', Path(output) / LIBRARY)
    return 0


if __name__ == '__main__':
    sys.exit(main())
