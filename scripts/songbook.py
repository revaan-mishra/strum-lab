"""Read a scanned chord songbook: one song per page, sections on the left, chords over lyrics.

Words (titles, section names, capo) come from Apple Vision on this Mac. It skips lone
letters, so chord names are matched by shape against a bold sans typeface instead.
Lyrics are never kept.
"""
import difflib
import json
import re
import shutil
import subprocess
import tempfile
from collections import defaultdict
from pathlib import Path

import fitz

HERE = Path(__file__).resolve().parent
INK = bytes(1 if v < 125 else 0 for v in range(256))
RUN = re.compile(b'\x01+')
SUFFIX = re.compile(r'^(#|b)?(m|maj|dim|aug)?(maj)?\d?\d?(sus\d?|add\d+)?$')
NAMES = ('intro', 'verse', 'chorus', 'bridge', 'outro', 'solo', 'pre', 'middle', 'link', 'interlude', 'instrumental', 'guitar', 'coda', 'ending', 'refrain', 'riff', 'break', 'tag', 'hook', 'turnaround', 'chords', 'section', 'main', 'half')

# Rows of the contents pages the recogniser misses.
MISSED = {'mrsrobinson': 'Simon & Garfunkel', 'sittinonthedockofthebay': 'Otis Redding', 'black': 'Pearl Jam', 'liveforever': 'Oasis', 'beforeyouaccuseme': 'Eric Clapton'}
# Letters this scan's recogniser reads wrongly in titles and credits.
FIXES = {'Lite': 'Life', 'Knoptler': 'Knopfler', 'Cruaup': 'Crudup', 'Parl McCart ney': 'Paul McCartney', 'Bob Markey': 'Bob Marley', 'Donto Foster': 'Donto Foster', 'Phil Medkey': 'Phil Medley', 'Taykor': 'Taylor', 'Mumtord': 'Mumford', 'Panl': 'Paul', 'Ashcrott': 'Ashcroft', 'Philkips': 'Phillips', 'Steve Schitt': 'Steve Schiff', 'Dexonge': 'DeLonge', 'Mark Hopus': 'Mark Hoppus', 'Golostein': 'Goldstein', 'Folkowill': 'Followill', 'Rafterty': 'Rafferty', 'Grohk': 'Grohl', 'Shitlett': 'Shiflett', '...Baby': 'Baby', 'vohn': 'John', 'Iravis': 'Travis', 'Eagke': 'Eagle', 'Parl Fuemana': 'Paul Fuemana', 'Marcy Lev': 'Marcy Lev'}


def ink(path):
    p = fitz.Pixmap(str(path))
    if p.n > 1:
        p = fitz.Pixmap(fitz.csGRAY, p)
    raw = p.samples
    if p.stride != p.width:
        raw = b''.join(raw[y * p.stride:y * p.stride + p.width] for y in range(p.height))
    return p.width, p.height, raw


def shapes(w, h, raw):
    """Connected dark shapes in the chart column: [x0, y0, x1, y1, area]."""
    left, right = int(.285 * w), int(.875 * w)
    parent, box, before = [0], [None], []
    dark = raw.translate(INK)

    def root(a):
        while parent[a] != a:
            parent[a] = parent[parent[a]]
            a = parent[a]
        return a

    for y in range(int(.115 * h), int(.93 * h)):
        now = []
        for m in RUN.finditer(dark, y * w + left, y * w + right):
            a, b, k = m.start() - y * w, m.end() - y * w, 0
            for pa, pb, pk in before:
                if pa <= b and pb >= a:
                    q = root(pk)
                    if not k:
                        k = q
                    elif q != k:
                        parent[q] = k
                        u, v = box[k], box[q]
                        box[k] = [min(u[0], v[0]), min(u[1], v[1]), max(u[2], v[2]), max(u[3], v[3]), u[4] + v[4]]
            if k:
                u = box[k]
                box[k] = [min(u[0], a), u[1], max(u[2], b), y + 1, u[4] + b - a]
            else:
                k = len(parent)
                parent.append(k)
                box.append([a, y, b, y + 1, b - a])
            now.append((a, b, k))
        before = now
    return [box[k] for k in range(1, len(parent)) if parent[k] == k and box[k][4] > 8]


def patch(w, raw, b, nx=10, ny=14):
    x0, y0, x1, y1 = b[:4]
    out = []
    for j in range(ny):
        ya = y0 + (y1 - y0) * j / ny
        yb = max(ya + 1, y0 + (y1 - y0) * (j + 1) / ny)
        for i in range(nx):
            xa = x0 + (x1 - x0) * i / nx
            xb = max(xa + 1, x0 + (x1 - x0) * (i + 1) / nx)
            total = count = 0
            for y in range(int(ya), min(y1, int(yb + .999))):
                row = raw[y * w + int(xa):y * w + min(x1, int(xb + .999))]
                total += sum(row)
                count += len(row)
            out.append(max(0, min(1, (210 - (total / count if count else 255)) / 150)))
    return out


def letters():
    out = {}
    with fitz.open() as doc:
        for ch in 'ABCDEFGmsuadgj79654213/()♯♭':
            page = doc.new_page(width=60, height=60)
            if ch in '♯♭':
                writer = fitz.TextWriter(page.rect)
                writer.append((20, 40), ch, font=fitz.Font('cjk'), fontsize=25)
                writer.write_text(page)
            else:
                page.insert_text((20, 40), ch, fontname='hebo', fontsize=25)
            p = page.get_pixmap(colorspace=fitz.csGRAY)
            at = [(i % p.width, i // p.width) for i, v in enumerate(p.samples) if v < 125]
            xs, ys = [x for x, _ in at], [y for _, y in at]
            b = [min(xs), min(ys), max(xs) + 1, max(ys) + 1]
            out[ch] = (patch(p.width, p.samples, b), (b[2] - b[0]) / (b[3] - b[1]))
    return out


def nearest(sample, ratio, known, among):
    return min((sum((x - y) ** 2 for x, y in zip(sample, known[ch][0])) / len(sample) + .25 * (ratio - known[ch][1]) ** 2, ch) for ch in among)


def bar_lines(w, h, raw, y, unit):
    """Thin upright strokes, taller than any letter, that cross this row."""
    top, low = max(0, int(y - 30 * unit)), min(h, int(y + 30 * unit))
    band = [raw[r * w:(r + 1) * w] for r in range(top, low)]
    middle = int(y) - top
    out = []
    for x in range(int(.29 * w), int(.875 * w)):
        if min(band[middle][x], band[middle][x - 1]) > 185:
            continue
        a = b = middle
        while a > 0 and min(band[a - 1][x], band[a - 1][x - 1]) < 185:
            a -= 1
        while b < len(band) - 1 and min(band[b + 1][x], band[b + 1][x - 1]) < 185:
            b += 1
        if 26 * unit <= b - a <= 50 * unit:
            if out and x - out[-1][2] <= 1:
                out[-1][2] = x + 1
            else:
                out.append([x, top + a, x + 1, top + b])
    return [b for b in out if b[2] - b[0] <= 9 * unit]


def chord_rows(w, h, raw, known, scale=1):
    """Rows of (x, chord) and bar lines, top to bottom."""
    unit = h / 2000 * scale
    found, dots, rest = [], [], []
    for b in shapes(w, h, raw):
        wide, tall = b[2] - b[0], b[3] - b[1]
        fill = b[4] / (wide * tall)
        if 14 * unit <= tall <= 21 * unit and 8 * unit <= wide <= 23 * unit:
            d, ch = nearest(patch(w, raw, b), wide / tall, known, 'ABCDEFG')
            if d < .125 and fill > .33:
                found.append((b, ch))
                continue
        if 3 * unit <= tall <= 7 * unit and 3 * unit <= wide <= 7 * unit and fill > .6:
            dots.append(b)
        elif tall <= 27 * unit and wide <= 24 * unit:
            rest.append(b)
    chords = []
    for b, ch in found:
        name, edge, slash = ch, b[2], 0
        parts = sorted((r for r in rest if r[0] > b[0] and r[1] > b[1] - 6 * unit and r[3] < b[3] + 6 * unit and r[0] - b[2] < 90 * unit), key=lambda r: r[0])
        near = [r for r in rest if r[0] < b[0] and b[0] - r[2] < 5 * unit and r[1] < b[3] and r[3] > b[1]]
        # A letter or a full stop right before it means a word, or the C of "N.C.".
        lead = any(9 * unit <= r[3] - r[1] <= 23 * unit for r in near) or any(0 <= b[0] - d[2] < 6 * unit and abs(d[3] - b[3]) < 3 * unit for d in dots)
        for place, r in enumerate(parts):
            if r[0] - edge > 5.5 * unit:
                break
            tall = r[3] - r[1]
            if ch == 'B' and name == 'B' and tall <= 8 * unit and r[2] - r[0] <= 7 * unit and b[3] - r[3] >= 4 * unit:
                # Only the bowl of a faint flat sign.
                name, edge = 'Bb', max(r[2], b[2] + 8 * unit)
                continue
            if tall < 7 * unit:
                continue
            d, c = nearest(patch(w, raw, r), (r[2] - r[0]) / tall, known, 'msuadgj79654213/()')
            if c == '/' and d < .16:
                slash = r[2]
            above, below, broad = b[1] - r[1], b[3] - r[3], r[2] - r[0]
            if place == 0 and (above >= 2 * unit or broad <= 8 * unit and tall >= 15 * unit and below >= (1 if ch == 'B' else 2) * unit) and below > 0:
                # Sharps and flats stand higher than the letter; numbers do not.
                sign = {'B': '♭', 'E': '♭', 'F': '♯', 'C': '♯'}.get(ch) or nearest(patch(w, raw, r), broad / tall, known, '♯♭')[1]
                name += {'♯': '#', '♭': 'b'}[sign]
                edge = max(r[2], b[2] + 8 * unit)
                continue
            if name[1:] in ('#', 'b') and r[0] < edge:
                continue
            if c in '()/' or d > .16:
                break
            name += c
            edge = r[2]
        beside = [r for r in parts if edge - 4 * unit < r[0] < edge + 30 * unit and r[2] > edge + 3 * unit and r[3] - r[1] > 9 * unit]
        if 'ma' in name or (name.endswith('m') and len(beside) >= 2 and beside[0][0] - edge < 5.5 * unit):
            # Only the major seventh spells a word after the root.
            name = name.split('m')[0] + 'maj7'
        elif not slash and any(r[0] - edge < 4.5 * unit and nearest(patch(w, raw, r), (r[2] - r[0]) / (r[3] - r[1]), known, ')/msu')[1] != ')' for r in beside):
            continue
        while len(name) > 1 and not SUFFIX.match(name[1:]):
            name = name[:-1]
        chords.append((b[0], (b[1] + b[3]) / 2, name, lead, slash))
    # A letter straight after a slash is the bass note of the chord before it.
    basses = set()
    for n, c in enumerate(chords):
        bass = c[4] and next((k for k, o in enumerate(chords) if 0 <= o[0] - c[4] + 3 * unit < 10 * unit and abs(o[1] - c[1]) < 9 * unit), None)
        if bass:
            chords[n] = (*c[:2], c[2] + '/' + chords[bass][2][:2].rstrip('msad0123456789'), *c[3:])
            basses.add(bass)
    chords = [c for n, c in enumerate(chords) if n not in basses and not c[3]]
    # Faint signs: the same chord printed clearly elsewhere on the page decides.
    names = {c[2] for c in chords}
    fixed = {n: n + '#' for n in names if n.endswith('/F') and (n[0] == 'D' or n + '#' in names)}
    if 'Bb' in names and not {'B5', 'B7'} & names:
        fixed['B'] = 'Bb'
    chords = [(*c[:2], fixed.get(c[2], c[2]), *c[3:]) for c in chords]
    rows = []
    for c in sorted(chords, key=lambda c: c[1]):
        for row in rows:
            if abs(row['y'] - c[1]) < 9 * unit * scale:
                row['chords'].append(c)
                break
        else:
            rows.append({'y': c[1], 'chords': [c], 'bars': [], 'pairs': scale > 1})
    for row in rows:
        row['chords'].sort()
        lines = bar_lines(w, h, raw, row['y'], unit)
        for b in lines:
            near = [d for d in dots if b[1] < d[1] < b[3] and min(abs(d[0] - b[2]), abs(b[0] - d[2])) < 13 * unit]
            side = 0
            if len(near) >= 2:
                side = 1 if near[0][0] > b[2] else -1
            if row['bars'] and b[0] - row['bars'][-1][0] < 14 * unit:
                row['bars'][-1] = (row['bars'][-1][0], row['bars'][-1][1] or side)
            else:
                row['bars'].append((b[0], side))
    rows = [r for r in rows if r['chords']]
    if not rows and scale == 1:
        # A few pages print their boxed progression in larger type.
        return chord_rows(w, h, raw, known, 1.3)
    return rows, unit


def split_row(row, unit):
    """Bars of one row, each a list of chord names, plus how often the row is played."""
    lines = row['bars']
    chords = [(x, name) for x, _, name, *_ in row['chords']]
    if not lines and row['pairs']:
        names = [name for _, name in chords]
        return [names[n:n + 2] for n in range(0, len(names), 2)], 1
    if not lines:
        return [[name] for _, name in chords], 1
    out, usual = [], 0
    edges = [-1e9] + [x for x, _ in lines] + [1e9]
    for n, (a, b) in enumerate(zip(edges, edges[1:])):
        inside = [name for x, name in chords if a < x < b]
        closed = 0 < n < len(edges) - 2
        if closed:
            if inside:
                out.append(inside)
                usual = max(usual, len(inside))
            elif b - a > 34 * unit and out:
                out.append([out[-1][-1]])
        elif n == 0:
            out += [[name] for name in inside]
        elif inside:
            first = min(len(inside), usual or 1)
            out.append(inside[:first])
            out += [[name] for name in inside[first:]]
    twice = any(side == -1 for _, side in lines)
    return out, 2 if twice else 1


def section_names(words):
    """Section labels in the grey column with their height on the page."""
    found = []
    for text, x0, y0, x1, y1 in sorted((w for w in words if .165 < w[1] < .3 and w[2] > .115), key=lambda w: (round((w[2] + w[4]) / 2, 2), w[1])):
        middle = (y0 + y1) / 2
        if found and abs(found[-1]['y'] - middle) < .008 and x0 - found[-1]['x'] < .035:
            found[-1]['name'] += ' ' + text
            found[-1]['x'] = x1
        elif x0 < .235 and y1 - y0 < .024:
            found.append({'name': text, 'y': middle, 'x': x1})
    return [f for f in found if re.split(r'\W', f['name'].lower())[0] in NAMES]


def write_song(words, rows, unit, height):
    # The bold heading over a boxed progression is not a chord row.
    heads = [(w[2] + w[4]) / 2 * height for w in words if w[0].lower().startswith('progression')]
    rows = [r for r in rows if not any(abs(r['y'] - y) < 14 * unit for y in heads)]
    names = section_names(words)
    if not names and rows:
        names = [{'name': 'Song', 'y': 0}]
    played, lines = {}, []
    # "Chord progression throughout" is boxed above the first section.
    loop = []
    first = names[0]['y'] * height - 48 * unit if names else 0
    if any(w[0].lower().startswith('progression') and (w[2] * height) < first for w in words):
        loop = [bar for row in rows if row['y'] < first for bar in split_row(row, unit)[0]]
    for n, sec in enumerate(names):
        top = sec['y'] * height - 48 * unit
        low = names[n + 1]['y'] * height - 48 * unit if n + 1 < len(names) else .93 * height
        note = ' '.join(w[0] for w in sorted((w for w in words if .29 < w[1] < .88 and top < (w[2] + w[4]) / 2 * height - 20 * unit < low), key=lambda w: (round(w[2], 2), w[1])))
        mine = []
        for row in rows:
            if top <= row['y'] < low:
                bars, times = split_row(row, unit)
                beside = ' '.join(w[0] for w in words if abs((w[2] + w[4]) / 2 * height - row['y']) < 14 * unit)
                m = re.search(r'(?:play\s*)?[x×]\s?([2-8])\b|\b([2-8])\s?[x×]\b', beside, re.I)
                mine += bars * (int(m[1] or m[2]) if m else times)
        label = re.sub(r'\s+', ' ', sec['name']).strip(' :.')
        base = re.sub(r'\s*\d+.*$', '', label).lower()
        if not mine:
            m = re.search(r'\b(?:as|repeat)\s+([A-Za-z-]+)\s*(\d)?', note, re.I)
            if m:
                want = m[1].lower()
                mine = played.get(want + (' ' + m[2] if m[2] else '')) or played.get(want + ' 1') or played.get(want)
            mine = mine or played.get(base + ' 1') or played.get(base)
        if not mine and loop:
            m = re.search(r'progression\s*[x×]\s?(\d+)', note, re.I)
            sung = {round(w[2] * height / (16 * unit)) for w in words if .29 < w[1] < .5 and top + 20 * unit < (w[2] + w[4]) / 2 * height < low}
            mine = loop * (min(16, int(m[1])) if m else max(1, round(len(sung) * 2 / len(loop))))
        if not mine:
            continue
        played.setdefault(label.lower(), mine)
        played.setdefault(base, mine)
        lines.append((re.sub(r'(\d)\s+\D+$', r'\1', label).strip(' _'), mine))
    return lines


def book_pages(path):
    """Pages of a scanned PDF as picture files, or nothing if it is not a scan of songs."""
    folder = Path(tempfile.mkdtemp(prefix='strum-book-'))
    files = []
    with fitz.open(path) as doc:
        for page in doc:
            images = page.get_images()
            if not images:
                continue
            data = doc.extract_image(images[0][0])
            file = folder / f'{page.number:04d}.{data["ext"]}'
            file.write_bytes(data['image'])
            files.append(file)
    return folder, files


def recognise(files, folder):
    """Words of each page, read by Apple Vision. None when this Mac cannot do it."""
    if not shutil.which('swiftc'):
        return None
    tool = folder / 'words'
    if subprocess.run(['swiftc', '-O', str(HERE / 'words.swift'), '-o', str(tool)], capture_output=True).returncode:
        return None
    run = subprocess.run([str(tool), *map(str, files)], capture_output=True, text=True)
    lines = [json.loads(line) for line in run.stdout.splitlines()]
    return lines if len(lines) == len(files) else None


def contents(pages):
    """Performer of each song, from the pages that list title, performer and page number."""
    found = dict(MISSED)
    for words in pages:
        numbers = [w for w in words if w[1] > .74 and re.fullmatch(r'\d{1,3}', w[0])]
        if len(numbers) < 12:
            continue
        titles = [w for w in words if .19 < w[1] < .29 and w[3] - w[1] > .01]
        left = sorted(w[1] for w in titles)[len(titles) // 2]
        for first in titles:
            if abs(first[1] - left) > .02:
                continue
            y = (first[2] + first[4]) / 2
            row = sorted((w for w in words if abs((w[2] + w[4]) / 2 - y) < .0065 and left - .02 < w[1] < .74), key=lambda w: w[1])
            split = max(range(1, len(row)), key=lambda n: row[n][1] - row[n - 1][3], default=0) if len(row) > 1 else 0
            if split and row[split][1] > .4:
                title, by = (' '.join(w[0] for w in part) for part in (row[:split], row[split:]))
                found[plain(title)] = by
    return found


def plain(title):
    return re.sub(r'[^a-z0-9]', '', title.lower())


def performer(title, listed):
    near = difflib.get_close_matches(plain(title), listed, 1, .74) or [k for k in listed if len(plain(title)) > 8 and k.startswith(plain(title))]
    return listed[near[0]] if near else ''


def page_song(file, words, known):
    head = [w for w in words if w[2] < .1 and .17 < w[1] < .78 and w[0].lower() not in ('capo', 'fret')]
    credit = next((w for w in head if re.match(r'words|music|traditional|lyrics', w[0], re.I) and w[2] > .06), None)
    if not credit:
        # Small print is hard to read; the credit still sits on its own line.
        credit = next((w for w in head if w[2] > .07 and section_names(words)), None)
    if not credit:
        return None
    line = (credit[2] + credit[4]) / 2
    title = ' '.join(w[0] for w in sorted((w for w in head if (w[2] + w[4]) / 2 < line - .012), key=lambda w: w[1]))
    by = ' '.join(w[0] for w in sorted((w for w in head if abs((w[2] + w[4]) / 2 - line) < .014), key=lambda w: w[1]))
    by = 'Traditional' if by.lower().startswith('trad') else re.sub(r'^.*?\bb?[yv]y?\s+', '', by.replace('Dy ', 'by '), count=1)
    by = re.sub(r'\s*[$#‡†+•]\s*', ' & ', by).strip(' &,')
    by = re.sub(r'(?<=\w)&', ' &', re.sub(r'& (?:Music|Words) by', '&', by))
    for wrong, right in FIXES.items():
        title, by = title.replace(wrong, right), by.replace(wrong, right)
    capo = 0
    if any(w[0].lower() == 'capo' and w[1] > .7 and w[2] < .13 for w in words):
        capo = next((int(w[0]) for w in words if re.fullmatch(r'\d', w[0]) and w[1] > .74 and .09 < w[2] < .14), 0)
    w, h, raw = ink(file)
    rows, unit = chord_rows(w, h, raw, known)
    lines = write_song(words, rows, unit, h)
    return {'title': title, 'by': by, 'capo': capo, 'sections': lines} if title and lines else None


def read_book(path):
    folder, files = book_pages(path)
    try:
        known = letters()
        # Word recognition is the slow step, so it only sees pages that have chord names.
        files = [f for n, f in enumerate(files) if n < 5 or chord_rows(*ink(f), known)[0]]
        words = recognise(files, folder) if files else None
        if words is None:
            return []
        listed = contents(words[:5])
        songs = [page_song(f, w, known) for f, w in zip(files, words)]
        for song in filter(None, songs) if len(listed) > len(MISSED) else ():
            song['by'] = performer(song['title'], listed) or song['by']
            for wrong, right in FIXES.items():
                song['by'] = song['by'].replace(wrong, right)
        return [s for s in songs if s and sum(len(b) for _, b in s['sections']) >= 4]
    finally:
        shutil.rmtree(folder, ignore_errors=True)
