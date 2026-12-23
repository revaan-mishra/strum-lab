"""Read engraved guitar tab PDFs (Power Tab / Guitar Pro prints) into timed bars.

The fret numbers in these PDFs are text placed over drawn staves, and the notation
above them uses a music font. This module reads both by position: frets come from the
tab staff, note lengths from the noteheads, stems, beams, flags, dots and tuplets.
A bar is "exact" only when its lengths add up to the time signature.
"""
import re
from collections import Counter, defaultdict
from fractions import Fraction as F

import fitz

HEADS = {'V': 1, '}': 1, 't': 1, 'W': 2, 'q': 2, 'U': 4, 'w': 4}
GRACE = 'zRaAZ'
RESTS = {'j': F(1), 'k': F(1, 2), 'l': F(1, 4), 'm': F(1, 8), 'n': F(1, 16)}
FLAGS = {'c': 1, 'u': 1, 'd': 2, 'v': 2, 'x': 3, 'y': 3, 's': 3, 'h': 3}
TUPLET = {3: F(2, 3), 5: F(4, 5), 6: F(4, 6), 7: F(4, 7), 9: F(8, 9), 10: F(8, 10), 11: F(8, 11), 12: F(8, 12), 13: F(8, 13)}
CHORD = re.compile(r'^[A-G](?:#|b)?(?:(?:maj|min|m|M|sus|add|dim|aug|no|alt|\+|-|°|ø)?(?:#|b|\+|-)?\d{0,2})*(?:\([^)]{1,9}\))?(?:/[A-G](?:#|b)?|/9|/6)?(?:\s?(?:type\s?\d|\*|[IVX]+))?$')


# Guitar Pro prints with its own font: tab numbers start at '!', symbols vary by size.
GP = {23: {'B': 'V', 'A': 'W', '=': '}', '@': 'U'}, 19: {'H': 'c', 'I': 'd', 'J': 'x', 'L': 'u', 'M': 'v', 'N': 'y'}, 20: {'P': 'j', 'Q': 'k', 'R': 'l', 'S': 'm'}, 11: {'h': 'P'}}


def _guitar_pro(c):
    size = round(c['size'])
    if size in (7, 8) and '!' <= c['c'] <= '*':
        c.update(c=chr(ord(c['c']) - 0x21 + 48), font='GP digits')
    elif size == 18 and c['c'].isdigit():
        c.update(font='GP music')
    elif c['c'] in GP.get(size, {}):
        c.update(c=GP[size][c['c']], font='GP music', size=18)
    else:
        c.update(c='?', font='GP other')
    return c


def _shapes(page):
    """Split drawings into horizontal lines, vertical lines, blocks and dots."""
    hs, vs, blocks, dots, segs = [], [], [], [], []

    def box(x0, y0, x1, y1):
        w, h = x1 - x0, y1 - y0
        if h <= .95 and w > 1.2:
            hs.append((x0, x1, (y0 + y1) / 2))
        elif w <= .95 and h > 1.2:
            vs.append(((x0 + x1) / 2, y0, y1))
        elif w > 1.2 or h > 1.2:
            blocks.append((x0, y0, x1, y1))

    for g in page.get_drawings():
        if g.get('fill') and min(g['fill']) > .9 and not g.get('color'):
            continue
        sub = []
        curved = False
        end = None

        def flush():
            if not sub:
                return
            xs = [p[0] for p in sub]
            ys = [p[1] for p in sub]
            x0, x1, y0, y1 = min(xs), max(xs), min(ys), max(ys)
            if curved:
                if .7 < x1 - x0 < 4 and .7 < y1 - y0 < 4:
                    dots.append(((x0 + x1) / 2, (y0 + y1) / 2, x1 - x0))
            elif len(sub) > 4 and 'f' in g['type']:
                box(x0, y0, x1, y1)

        for it in g['items']:
            if it[0] == 'l':
                a, b = it[1], it[2]
                if end is None or abs(a.x - end[0]) > .05 or abs(a.y - end[1]) > .05:
                    flush()
                    sub, curved = [], False
                sub += [(a.x, a.y), (b.x, b.y)]
                end = (b.x, b.y)
                if 's' in g['type'] or len(g['items']) == 1:
                    if abs(a.y - b.y) < .3 and abs(a.x - b.x) > .6:
                        hs.append((min(a.x, b.x), max(a.x, b.x), (a.y + b.y) / 2))
                    elif abs(a.x - b.x) < .3 and abs(a.y - b.y) > .6:
                        vs.append(((a.x + b.x) / 2, min(a.y, b.y), max(a.y, b.y)))
                    else:
                        segs.append((a.x, a.y, b.x, b.y))
            elif it[0] == 'c':
                a, b = it[1], it[4]
                if end is None or abs(a.x - end[0]) > .05 or abs(a.y - end[1]) > .05:
                    flush()
                    sub, curved = [], False
                curved = True
                sub += [(p.x, p.y) for p in it[1:5]]
                end = (b.x, b.y)
            else:
                r = it[1] if it[0] == 're' else it[1].rect
                box(r.x0, r.y0, r.x1, r.y1)
        flush()
    return hs, vs, blocks, dots, segs


def _staves(hs, count, lo, hi):
    """Find groups of evenly spaced long horizontal lines."""
    rows = defaultdict(list)
    for x0, x1, y in hs:
        rows[round(y * 4) / 4].append((x0, x1))
    lines = []
    for y in sorted(rows):
        parts = sorted(rows[y])
        x0, x1 = parts[0]
        merged = []
        for a, b in parts[1:]:
            if a <= x1 + 1:
                x1 = max(x1, b)
            else:
                merged.append((x0, x1))
                x0, x1 = a, b
        merged.append((x0, x1))
        for a, b in merged:
            if b - a > 60:
                if lines and y - lines[-1][2] < .8 and abs(a - lines[-1][0]) < 3:
                    continue
                lines.append((a, b, y))
    out, used = [], set()
    for i, (a, b, y) in enumerate(lines):
        if i in used:
            continue
        for j in range(i + 1, min(i + 4, len(lines))):
            gap = lines[j][2] - y
            if not lo <= gap <= hi or abs(lines[j][0] - a) > 3:
                continue
            chain = [i]
            want = y + gap
            for k in range(j, len(lines)):
                if abs(lines[k][2] - want) < max(.9, gap * .15) and abs(lines[k][0] - a) < 3:
                    chain.append(k)
                    want = lines[k][2] + gap
                    if len(chain) == 7:
                        break
                elif lines[k][2] > want + 1:
                    break
            if len(chain) == count:
                used.update(chain)
                out.append({'x0': a, 'x1': min(lines[c][1] for c in chain), 'ys': [lines[c][2] for c in chain], 'gap': (lines[chain[-1]][2] - y) / (count - 1)})
                break
    return out


def _chars(page):
    out = []
    for block in page.get_text('rawdict')['blocks']:
        for line in block.get('lines', []):
            if abs(line['dir'][0] - 1) > .01:
                continue
            for span in line['spans']:
                for c in span['chars']:
                    if c['c'].isspace():
                        continue
                    out.append((_guitar_pro if 'Guitar Pro' in span['font'] else dict)({'c': c['c'], 'x': c['origin'][0], 'y': c['origin'][1], 'x1': c['bbox'][2], 'size': span['size'], 'font': span['font'].split('+')[-1], 'bold': bool(span['flags'] & 16) or 'Bold' in span['font'], 'italic': bool(span['flags'] & 2) or 'Italic' in span['font']}))
    return out


def _words(chars, gap=.28):
    """Join characters into runs on one baseline; music-font accidentals join chord names."""
    rows = defaultdict(list)
    for c in chars:
        rows[round(c['y'])].append(c)
    keys = sorted(rows)
    seen, out = set(), []
    for k in keys:
        if k in seen:
            continue
        row = rows[k] + (rows[k + 1] if k + 1 in rows else [])
        if k + 1 in rows:
            seen.add(k + 1)
        run = None
        for c in sorted(row, key=lambda c: c['x']):
            if run and -2 < c['x'] - run['x1'] < gap * run['size'] * 1.35 and abs(c['size'] - run['size']) < 1.2:
                run['text'] += (' ' if c['x'] - run['x1'] > gap * run['size'] * .62 else '') + c['c']
                run['x1'] = c['x1']
            else:
                run = {'text': c['c'], 'x': c['x'], 'x1': c['x1'], 'y': c['y'], 'size': c['size'], 'bold': c['bold'], 'italic': c['italic']}
                out.append(run)
    return out


def _duration_columns(staff, u, chars, hs, vs, blocks, dots, words, heads=HEADS, width=4.32):
    """Read noteheads and rests of one notation staff as (x, voice, length)."""
    top, bottom = staff['ys'][0], staff['ys'][-1]
    lo, hi = top - 34 * u, bottom + 34 * u
    near = [c for c in chars if c['music'] and lo < c['y'] < hi]
    stems = [v for v in vs if v[2] - v[1] > 7 * u and v[1] > lo - 20 * u and v[2] < hi + 20 * u]
    beams = [b for b in blocks if .8 * u < b[3] - b[1] < 2.6 * u and b[2] - b[0] > 2.5 * u and lo - 20 * u < b[1] < hi + 20 * u]
    flags = [c for c in near if c['c'] in FLAGS]
    walls = [(b[0], b[2]) for b in blocks if b[3] - b[1] > 3.5 * staff['gap'] and b[2] - b[0] < 5 * u and b[1] < top + 2]
    pair = lambda d: any(abs(o[0] - d[0]) < .4 and .8 * staff['gap'] < abs(o[1] - d[1]) < 2.4 * staff['gap'] for o in dots)
    dots = [d for d in dots if not (any(-9 * u < d[0] - a < 0 for a, b in walls) and pair(d))]
    items = []
    groups = defaultdict(list)
    taken = defaultdict(set)
    for c in near:
        if c['c'] not in heads:
            continue
        head = heads[c['c']]
        spot = (round(c['x']), round(c['y']))
        w = width * u
        best = None
        for i, (sx, y0, y1) in enumerate(stems):
            if y0 - 2.2 * u <= c['y'] <= y1 + 2.2 * u:
                d = min(abs(sx - c['x']), abs(sx - c['x'] - w))
                if i in taken[spot]:
                    continue
                if d < (2.4 if c['c'] in 'tq' else 1.1) * u and (best is None or d < best[0]):
                    best = (d, i)
        if head == 4 or not best:
            groups[('free', round(c['x']), c['y'] < (top + bottom) / 2)].append(c)
        else:
            taken[spot].add(best[1])
            groups[('stem', best[1])].append(c)
    for key, group in groups.items():
        length = F(4 if group[0]['c'] == 'q' and key[0] == 'free' else heads[group[0]['c']])
        ys = [h['y'] for h in group]
        xs = Counter(round(h['x'], 1) for h in group).most_common(1)[0][0]
        voice = None
        if key[0] == 'stem':
            sx, y0, y1 = stems[key[1]]
            up = min(ys) - y0 > y1 - max(ys)
            voice = 'u' if up else 'd'
            tip = y0 if up else y1
            if length == 1:
                rows = sorted({round((b[1] + b[3]) / 2, 1) for b in beams if b[0] - .8 * u <= sx <= b[2] + .8 * u and (tip - 2.5 * u <= (b[1] + b[3]) / 2 <= tip + 13 * u if up else tip - 13 * u <= (b[1] + b[3]) / 2 <= tip + 2.5 * u)})
                n = sum(1 for i, y in enumerate(rows) if not i or y - rows[i - 1] > 1.4 * u)
                if not n:
                    n = max((FLAGS[f['c']] for f in flags if abs(f['x'] - sx) < 1.6 * u and y0 - 9 * u < f['y'] < y1 + 9 * u), default=0)
                length = F(1, 2 ** n)
        left = max(h['x'] for h in group) + 4.3 * u
        level = 3 if heads is HEADS else 9
        side = [d for d in dots if d[2] < 3 * u and any(abs(d[1] - y) < level * u for y in ys)]
        one = [d for d in side if .3 * u < d[0] - left < 7 * u]
        if one:
            edge = max(d[0] for d in one)
            two = [d for d in side if 1.6 * u < d[0] - edge < 4.2 * u and any(abs(d[1] - o[1]) < .5 * u for o in one)]
            two = two or [d for d in one if any(1.6 * u < d[0] - o[0] < 4.2 * u and abs(d[1] - o[1]) < .5 * u for o in one)]
            length *= F(7, 4) if two else F(3, 2)
        items.append({'x': xs + 2.16 * u, 'v': voice, 'n': length, 'rest': False, 'y': sum(ys) / len(ys)})
    for c in near:
        if c['c'] in RESTS and top - 12 * u < c['y'] < bottom + 14 * u:
            n = RESTS[c['c']]
            if any(.5 * u < d[0] - c['x'] - 4 * u < 7 * u and abs(d[1] - c['y']) < 8 * u for d in dots):
                n *= F(3, 2)
            items.append({'x': c['x'] + 2.16 * u, 'v': None, 'n': n, 'rest': True, 'y': c['y']})
    for x0, y0, x1, y1 in blocks:
        if 3.5 * u < x1 - x0 < 7 * u and 1.4 * u < y1 - y0 < 3 * u and top - 14 * u < y0 < bottom + 14 * u:
            if any((abs(sx - x0) < 1.2 * u or abs(sx - x1) < 1.2 * u) and s0 - 2 * u < y0 < s1 + 2 * u for sx, s0, s1 in stems):
                continue
            at = (y0 - top) / staff['gap']
            on = abs(at - round(at))
            half = abs((y1 - top) / staff['gap'] - round((y1 - top) / staff['gap'])) < on
            n = F(2 if half else 4)
            after = [d for d in dots if .5 * u < d[0] - x1 < 9 * u and abs(d[1] - y0) < 5 * u]
            if after:
                n *= F(7, 4) if len({round(d[0]) for d in after}) > 1 else F(3, 2)
            items.append({'x': (x0 + x1) / 2, 'v': None, 'n': n, 'rest': True, 'y': y0, 'bar': n == 4})
    brackets = []
    # A tuplet number sits in the gap of a bracket.
    for w in words:
        ratio = re.fullmatch(r'(\d{1,2})(?::(\d))?', w['text'].replace(' ', ''))
        if not ratio or not ratio[2] and int(ratio[1]) not in TUPLET or ratio[2] == '0' or ratio[1] in ('0', '00') or not lo - 16 * u < w['y'] < hi + 16 * u:
            continue
        mid = w['y'] - w['size'] * .33
        left = [h for h in hs if abs(h[2] - mid) < 4 * u and -1.5 < w['x'] - h[1] < 14 * u and h[1] - h[0] < 160 * u]
        right = [h for h in hs if abs(h[2] - mid) < 4 * u and -1.5 < h[0] - w['x1'] < 14 * u and h[1] - h[0] < 160 * u]
        if not left or not right or abs(left[0][2] - right[0][2]) > .7:
            continue
        brackets.append((min(h[0] for h in left), max(h[1] for h in right), F(int(ratio[2]), int(ratio[1])) if ratio[2] else TUPLET[int(ratio[1])], w['y'] < (top + bottom) / 2))
    return items, brackets


def _scaled(cols, brackets, slack, split):
    """Apply tuplet brackets, reaching `slack` past each end."""
    if not brackets:
        return cols
    out = [{**c, 'items': [dict(i) for i in c['items']]} for c in cols]
    everything = [i for c in out for i in c['items']]
    for a, b, ratio, above in brackets:
        inside = [i for i in everything if a - slack <= i['x'] <= b + slack]
        if split and len({i['v'] for i in inside if i['v']}) > 1:
            inside = [i for i in inside if i['v'] in (None, 'u' if above else 'd')]
        for i in inside:
            i['n'] *= ratio
    return out


def _solve_bar(bar, size):
    """Try the readings a bracket or an overlapping voice allows; keep the one that fits."""
    first = None
    u = bar.get('u', 1)
    for split in (True, False):
        for slack in (3 * u, 1.2 * u, 5.5 * u):
            got = _solve(_scaled(bar['cols'], bar.get('brackets'), slack, split), size)
            if got[1] is True:
                return got
            first = first or got
            if not bar.get('brackets'):
                return first
    return first


def _solve(cols, size):
    """Give each column a start time. Returns (times, exact)."""
    if not cols:
        return [], True
    have = [c for c in cols if c['items']]
    if len(have) == len(cols):
        shortest = [min(i['n'] for i in c['items']) for c in cols]
        if sum(shortest) == size:
            t, out = F(0), []
            for n in shortest:
                out.append(t)
                t += n
            return out, True
        # Two voices: stems up and stems down each keep their own clock.
        for start in ({'u': F(0), 'd': F(0)},):
            clock = dict(start)
            seen = {v: any(i['v'] == v for c in cols for i in c['items']) for v in 'ud'}
            ok, out, last = True, [], F(-1)
            for c in cols:
                at = {}
                for i in c['items']:
                    if i['v']:
                        at.setdefault(i['v'], i['n'])
                free = [i for i in c['items'] if not i['v']]
                for i in sorted(free, key=lambda i: i['y']):
                    options = [v for v in 'ud' if v not in at]
                    if not options:
                        continue
                    v = min(options, key=lambda v: (clock[v], v == 'd')) if len(free) == 1 else options[0]
                    at[v] = i['n']
                times = {clock[v] for v in at}
                t = max(times)
                if len(times) > 1:
                    # A voice may be silent without a written rest.
                    for v in at:
                        clock[v] = t
                if t <= last:
                    ok = False
                    break
                for v, n in at.items():
                    clock[v] = t + n
                out.append(t)
                last = t
            if ok and max(clock.values()) == size and last < size:
                return out, True
        total = sum(shortest)
        if total > size and total % size == 0 and total // size <= 4:
            # Several bars written without a barline between them.
            t, out = F(0), []
            for n in shortest:
                out.append(t)
                t += n
            return out, total
    else:
        known = [min(i['n'] for i in c['items']) for c in have]
        guess = Counter(known).most_common(1)[0][0] if known else F(1, 2)
        shortest = [min(i['n'] for i in c['items']) if c['items'] else guess for c in cols]
        total = sum(shortest)
    t, out = F(0), []
    for n in shortest:
        out.append(t)
        t += n * size / total
    return [F(round(x * 48), 48) for x in out], False


def read_pdf(path):
    doc = fitz.open(path)
    fitz.TOOLS.mupdf_display_errors(False)
    info = {'title': '', 'by': '', 'album': '', 'bpm': None, 'texts': [], 'tuning': '', 'capo': 0, 'pages': len(doc)}
    systems = []
    strings = 6
    # Printers often rename fonts, so recognise them by use: the music font draws the
    # noteheads and the bold text font draws the TAB clef.
    use = defaultdict(Counter)
    pages = [_chars(page) for page in doc]
    for chars in pages:
        for c in chars:
            use[c['font']][c['c'] if 14 < c['size'] < 22 else '-'] += 1
            if 9.4 < c['size'] < 10.2 and c['c'] in 'TAB':
                use[c['font']]['clef'] += 1
    signs = {f for f, n in use.items() if n['V'] + n['I'] + n['H'] > 1 and sum(n[k] for k in 'VUWIg_}4\\[tqfcukj') > .5 * sum(v for k, v in n.items() if k not in ('-', 'clef'))}
    bold = {f for f, n in use.items() if n['clef'] >= 3}
    for number, page in enumerate(doc):
        hs, vs, blocks, dots, segs = _shapes(page)
        tabs = _staves(hs, 6, 3.2, 14)
        chars = pages[number]
        if not tabs and number == 0 or strings == 4:
            tabs = _staves(hs, 4, 3.2, 14)
            strings = 4 if tabs else 6
        scores = _staves(hs, 5, 2.2, 9)
        clefs = [s['gap'] for s in scores if not any(abs(s['ys'][0] - y) < 1 for t in tabs for y in t['ys'])]
        unit = min(clefs) / 4.32 if clefs else tabs[0]['gap'] / 6.5 if tabs else 1
        for c in chars:
            c['music'] = c['font'] in signs and 14.5 * unit < c['size'] < 21.5 * unit
            c['bold'] = c['bold'] or c['font'] in bold
        # The accidental glyphs in chord names use the music font at text size.
        for c in chars:
            if c['font'] in signs and c['c'] in 'b`':
                c['c'], c['music'], c['size'] = {'b': '#', '`': 'b'}[c['c']], False, 7.9 * unit
                left = [t for t in chars if t is not c and 0 <= c['x'] - t['x'] < 9 * unit and abs(t['y'] - c['y']) < 6 * unit and t['c'] in 'ABCDEFG']
                if left:
                    near = max(left, key=lambda t: t['x'])
                    c['y'], c['size'], c['font'] = near['y'], near['size'], near['font']
        plain = [c for c in chars if not c['music']]
        words = _words(plain)
        info.setdefault('shapes', {}).update({k: v for k, v in _diagrams(vs, dots, plain, unit).items() if k not in info.get('shapes', {})})
        if number == 1:
            # Later pages repeat 'TITLE - Artist' in full.
            for block in page.get_text('dict', clip=fitz.INFINITE_RECT())['blocks']:
                for line in block.get('lines', []):
                    text = ''.join(x['text'] for x in line['spans']).strip()
                    if line['bbox'][1] < 45 and ' - ' in text and 8 < line['spans'][0]['size'] < 10.5 and not info.get('running') and text != 'Song Title - Artist':
                        info['running'] = text
        if number == 0:
            _heading(info, page, tabs, signs)
            _printed_setup(page, info)
        for tab in tabs:
            above = [s for s in scores if s['ys'][-1] < tab['ys'][0] and tab['ys'][0] - s['ys'][-1] < 150 * unit and abs(s['x0'] - tab['x0']) < 4]
            tab['score'] = max(above, key=lambda s: s['ys'][-1], default=None)
            tab['page'] = number
        prev = None
        for tab in tabs:
            head = tab['score']['ys'][0] if tab['score'] else tab['ys'][0]
            joined = prev and any(abs(v[0] - tab['x0']) < 1.5 and v[1] < prev['ys'][-1] - 1 and v[2] > head + 1 for v in vs)
            if prev and not joined:
                # Some printers draw the bracket as separate touching pieces.
                pieces = sorted((v[1], v[2]) for v in vs if abs(v[0] - tab['x0']) < 1.5 and v[2] > prev['ys'][-1] - 1 and v[1] < head + 1)
                reach = prev['ys'][-1]
                for a, b in pieces:
                    if a <= reach + 1.5:
                        reach = max(reach, b)
                joined = reach >= head - 1
            bars = _bars(tab, unit, chars, words, hs, vs, blocks, dots, segs)
            entry = {'tab': tab, 'bars': bars}
            if joined:
                systems[-1]['staves'].append(entry)
            else:
                floor = prev['ys'][-1] + 10 * unit if prev else 0
                systems.append({'staves': [entry], 'marks': _marks(tab, head, floor, unit, words, chars, info, hs), 'unit': unit, 'slash': _slashes(tab, head, floor, unit, chars, hs, vs, blocks, dots, segs, words)})
            prev = tab
    return info, systems


def text_only(text):
    return bool(re.search(r'[A-Za-z]{2}', text))


def _heading(info, page, tabs, signs):
    # Long titles run past the page edge, so read text outside the crop box too.
    limit = tabs[0]['ys'][0] if tabs else 9999
    rows = []
    for block in page.get_text('dict', clip=fitz.INFINITE_RECT())['blocks']:
        for line in block.get('lines', []):
            spans = [x for x in line['spans'] if x['text'].strip() and x['font'].split('+')[-1] not in signs and 'Guitar Pro' not in x['font']]
            text = re.sub(r'\s+', ' ', ''.join(x['text'] for x in spans)).strip()
            if spans and line['bbox'][3] < limit and line['bbox'][1] > 0:
                rows.append(((line['bbox'][1], max(x['size'] for x in spans)), text))
    rows.sort()
    biggest = max((size for (_, size), _ in rows), default=0)
    title = [t for (_, size), t in rows if biggest > 14 and abs(size - biggest) < 1.1]
    info['title'] = ' '.join(title[:2])
    for (_, s), t in rows:
        if text_only(t) and biggest > 24 and 12 < s < 14 and not info['by']:
            info['by'] = t
        m = re.match(r'As (?:recorded|performed|played) by\s+(.+)', t, re.I)
        if m and not info['by']:
            info['by'] = m[1].strip()
        m = re.match(r'\(?From the\s+(?:\d{4}\s+)?(?:Album|Single|Soundtrack|Movie)?\s*"?(.+?)"?\)?$', t, re.I)
        if m and not info['album']:
            info['album'] = m[1].strip()


def capo_fret(text):
    """'Capo II', 'capo 7 th fret' and 'Capo on fourth fret' all name a fret."""
    if not re.search(r'\bcapo', text, re.I) or re.search(r'without|w/out|out capo|no capo', text, re.I):
        return 0
    m = re.search(r'capo\D{0,14}?\b(\d{1,2}(?=\b|st|nd|rd|th)|[IVX]+\b)', text, re.I)
    if m:
        roman = {'I': 1, 'II': 2, 'III': 3, 'IV': 4, 'V': 5, 'VI': 6, 'VII': 7, 'VIII': 8, 'IX': 9, 'X': 10}
        return int(m[1]) if m[1].isdigit() else roman.get(m[1].upper(), 0)
    m = re.search(r'capo\W+(?:\w+\W+){0,3}?(first|second|third|fourth|fifth|sixth|seventh|eighth|ninth)\b', text, re.I)
    return 'first second third fourth fifth sixth seventh eighth ninth'.split().index(m[1].lower()) + 1 if m else 0


def _printed_setup(page, info):
    """Whole lines of the first page, for prints whose words cannot be told apart by position."""
    for block in page.get_text('dict')['blocks']:
        for line in block.get('lines', []):
            text = re.sub(r'\s+', ' ', ''.join(x['text'] for x in line['spans'])).strip()
            # A note about one guitar says nothing about the others.
            if re.search(r'this gtr|piano arr|(?:gtr|guitar)s?\.? ?(?:\d|[IVX]+\b)(?! ?(?:,|&|and\b))', text, re.I) and not re.search(r'\ball\b|&|\band\b', text, re.I):
                continue
            info['printed_capo'] = info.get('printed_capo') or capo_fret(text)
            if re.search(r'\btun(?:ed|n?ing|e)\b|\bdrop(?:ped)?[- ]?d\b|\bopen [A-G]\b', text, re.I) and re.search(r'\bopen [A-G]\b|step|1/2|½|drop|[A-G][#b]?(?:\W*[A-G][#b]?){5}|\(6\)', text, re.I):
                info['setup'] = (info.get('setup', '') + ' | ' + text).strip(' |')[:300]


def _marks(tab, head, floor, u, words, chars, info, hs):
    """Text above a system: section names, tempo, chords, repeat endings."""
    marks = {'sections': [], 'chords': [], 'tempo': [], 'endings': [], 'flow': [], 'segno': [], 'coda': []}
    for c in chars:
        if c['music'] and c['c'] in 'TS' and floor < c['y'] < head + 2 * u:
            marks['segno' if c['c'] == 'T' else 'coda'].append(c['x'])
    limit = tab['ys'][-1] + 30 * u
    ticks = [c for c in chars if c['music'] and c['c'] in 'PQ' and floor < c['y'] < head + 4 * u]
    for w in words:
        if not floor - 2 * u < w['y'] < limit:
            continue
        text = w['text'].strip()
        up = w['y'] < head - 2 * u
        m = re.search(r'=\s*(\d{2,3})', text)
        if m and ticks and up:
            near = min(ticks, key=lambda c: abs(c['x'] - w['x']) + 4 * abs(c['y'] - w['y']))
            if abs(near['y'] - w['y']) < 9 * u:
                marks['tempo'].append((w['x'], int(m[1]) * (2 if near['c'] == 'Q' else 1)))
                continue
        info['capo'] = info['capo'] or capo_fret(text)
        if re.search(r'\btun(?:ed|n?ing|e)\b|\bdrop(?:ped)?[- ]?d\b|half.?step|1/2.?step|½', text, re.I) and len(info['tuning']) < 300:
            info['tuning'] = (info['tuning'] + ' | ' + text).strip(' |')
        if re.search(r'D\.\s?[SC]\.|Da Coda|To Coda|al Coda|al Fine|\bFine\b', text):
            marks['flow'].append((w['x'], text))
            continue
        if not up:
            continue
        if re.fullmatch(r'(?:\d\.,?\s?)+', text) and any(abs(h[2] - (w['y'] - 8 * u)) < 6 * u and h[0] - 2 * u < w['x'] < h[1] for h in hs):
            marks['endings'].append((w['x'], [int(n) for n in re.findall(r'\d', text)]))
            continue
        boxed = any(o['bold'] and re.fullmatch(r'[A-Z]{1,2}\d?', o['text']) and 0 < w['x'] - o['x1'] < 16 * u and abs(o['y'] - w['y']) < 3 * u for o in words)
        if w['bold'] and len(text) > 2 and (boxed or re.match(r'(?:[A-Z]{1,2} )?(?:\d\w* )?(?:intro|verse|pre|chorus|bridge|solo|outro|interlude|coda|ending|main|guitar solo|refrain|break|riff)', text, re.I)) and not re.search(r'[=]|Gtr|step|tun', text, re.I) and re.search(r'[A-Za-z]{3}', text) and w['x'] < tab['x1']:
            marks['sections'].append((w['x'], re.sub(r'^[A-Z]{1,2}\s+(?=[A-Z])', '', text)[:40]))
            continue
        name = text.replace(' ', '')
        if not w['bold'] and not w['italic'] and w['size'] < 9.6 * u and w['y'] > head - 75 * u and (CHORD.match(name) or name == 'N.C.'):
            marks['chords'].append((w['x'], name))
    return marks


def _slashes(tab, head, floor, u, chars, hs, vs, blocks, dots, segs, words):
    """Rhythm slashes: a strummed part written above the staff as chord names and stems."""
    marks = [c for c in chars if c['music'] and c['c'] in '_^' and floor < c['y'] < head]
    if not marks:
        return []
    rows = Counter(round(c['y'] / (6 * u)) for c in marks)
    row = rows.most_common(1)[0][0]
    marks = [c for c in marks if abs(c['y'] / (6 * u) - row) < 1]
    y = sum(c['y'] for c in marks) / len(marks)
    only = [c for c in chars if not c['music'] or (c in marks) or (c['c'] in RESTS or c['c'] in FLAGS) and y - 24 * u < c['y'] < head - 1.5 * u]
    staff = {'ys': [y - 8 * u, y - 4 * u, y, y + 4 * u, y + 8 * u], 'gap': 4 * u}
    items, brackets = _duration_columns(staff, u, only, hs, vs, [b for b in blocks if b[1] < head - 2 * u], [d for d in dots if y - 8 * u < d[1] < head - u], words, {'_': 1, '^': 2}, 7.56)
    for i in items:
        i['x'] += 1.6 * u if not i['rest'] else 0
        i['mute'] = any(abs((g[0] + g[2]) / 2 - i['x']) < 3 * u and abs((g[1] + g[3]) / 2 - y - 3.5 * u) < 3 * u and abs(g[2] - g[0]) > 5 * u and (g[3] - g[1]) * (g[2] - g[0]) > 0 for g in segs)
    return [{'items': items, 'brackets': brackets}]


def _diagrams(vs, dots, words, u):
    """Chord boxes: name, six strings, dots, o/x marks and a starting fret."""
    rows = defaultdict(list)
    for x, y0, y1 in vs:
        if 14 * u < y1 - y0 < 34 * u:
            rows[(round(y0), round(y1))].append(x)
    out = {}
    text = _words([c for c in words if c['size'] < 9 * u]) if rows else []
    for (y0, y1), xs in rows.items():
        xs = sorted(set(round(x, 1) for x in xs))
        run = []
        for x in xs + [9999]:
            if run and not 3.4 * u < x - run[-1] < 5.2 * u:
                if len(run) in (4, 6):
                    gap = (run[-1] - run[0]) / (len(run) - 1)
                    left = run[0] - gap if len(run) == 4 else run[0]
                    name = [w for w in text if y0 - 13 * u < w['y'] < y0 - 2.5 * u and left - 4 * u < w['x'] < left + 5 * gap and re.match(r'[A-G]', w['text'])]
                    first = [w for w in text if y0 - 8 * u < w['y'] < y1 and left + 4.5 * gap < w['x'] < left + 5 * gap + 9 * u and re.match(r'\d+\s?fr', w['text'])]
                    base = int(re.match(r'\d+', first[0]['text'])[0]) if first else 1
                    fret = (y1 - y0) / 5 if (y1 - y0) / u > 20 else (y1 - y0) / 4
                    shape = []
                    for s in range(6):
                        at = left + s * gap
                        hit = [d for d in dots if abs(d[0] - at) < 1.4 * u and y0 < d[1] < y1]
                        if hit:
                            shape.append(int((min(d[1] for d in hit) - y0) / fret) + base)
                        elif any(c['c'] in 'xX' and abs(c['x'] + 1.8 * u - at) < 2 * u and y0 - 6 * u < c['y'] < y0 + u for c in words):
                            shape.append(None)
                        else:
                            shape.append(0)
                    if name and any(shape[i] for i in range(6)):
                        key = re.sub(r'\s+|\(?type.*|\d+\s?fr.*', '', name[0]['text'])
                        out.setdefault(key, shape)
                run = []
            run.append(x)
    return out


def _bars(tab, u, chars, words, hs, vs, blocks, dots, segs):
    ys = tab['ys']
    top, bottom, gap = ys[0], ys[-1], tab['gap']
    # Barlines cross the whole tab staff.
    lines = [v[0] for v in vs if v[1] < top + 1.2 and v[2] > bottom - 1.2 and tab['x0'] - 2 < v[0] < tab['x1'] + 2]
    thick = [(b[0] + b[2]) / 2 for b in blocks if b[1] < top + 1.2 and b[3] > bottom - 1.2 and b[2] - b[0] < 5 * u]
    edges = []
    for x in sorted(lines + thick):
        if edges and x - edges[-1][-1] < 7 * u:
            edges[-1].append(x)
        else:
            edges.append([x])
    if not edges or edges[0][0] > tab['x0'] + 6 * u:
        edges.insert(0, [tab['x0']])
    if edges[-1][-1] < tab['x1'] - 6 * u:
        edges.append([tab['x1']])
    digits = defaultdict(list)
    for c in chars:
        if c['music'] or not (c['c'].isdigit() or c['c'] in 'xX([)]*') or c['bold'] and c['c'] in 'xX':
            continue
        if not 4.2 * u < c['size'] < 13.5 * u or not tab['x0'] - 1 < c['x'] < tab['x1'] + 2:
            continue
        mid = c['y'] - c['size'] * .36
        row = min(range(len(ys)), key=lambda i: abs(ys[i] - mid))
        if abs(ys[row] - mid) < gap * .36:
            digits[row].append(c)
    frets = []
    normal = Counter(round(c['size'], 1) for v in digits.values() for c in v if c['c'].isdigit())
    base = normal.most_common(1)[0][0] if normal else 7.7 * u
    faces = Counter(c['font'] for v in digits.values() for c in v if c['c'].isdigit())
    face = faces.most_common(1)[0][0] if faces else ''
    hints = [c['x'] for c in chars if c['music'] and c['c'] in GRACE and tab['score'] and tab['score']['ys'][0] - 40 * u < c['y'] < top]
    for row, line in digits.items():
        run = None
        runs = []
        for c in sorted(line, key=lambda c: c['x']):
            if run and c['x'] - run['x1'] < 1.1 * u:
                run['t'] += c['c']
                run['x1'] = c['x1']
            else:
                run = {'t': c['c'], 'x': c['x'], 'x1': c['x1'], 'size': c['size'], 'font': c['font']}
                runs.append(run)
        for r in runs:
            m = re.fullmatch(r'([(\[]?)(\d{1,2}|[xX])([)\]]?)\*?', r['t'])
            if not m or m[2].isdigit() and int(m[2]) > 29:
                continue
            frets.append({'x': (r['x'] + r['x1']) / 2, 's': (5 if len(ys) == 6 else 3) - row, 'f': None if m[2] in 'xX' else int(m[2]), 'held': m[1] == '(', 'grace': r['size'] < base * .93 or (r['font'] != face and any(abs(h + 2 * u - (r['x'] + r['x1']) / 2) < 6 * u for h in hints))})
    items, brackets = _duration_columns(tab['score'], u, chars, hs, vs, blocks, dots, words) if tab['score'] else ([], [])
    between = [w for w in words if (tab['score']['ys'][-1] if tab['score'] else top - 40 * u) < w['y'] < bottom + 22 * u]
    ring = _spans(between, hs, u, r'let ring')
    palm = _spans(between, hs, u, r'P\.\s?M\.?')
    legato = [w['x'] for w in between if w['text'].strip() in ('H', 'P', 'T') and w['y'] > bottom]
    slides = [s for s in segs if top - 4 < s[1] < bottom + 4 and top - 4 < s[3] < bottom + 4 and 2 * u < abs(s[2] - s[0]) < 90 * u]
    score = tab['score']
    sigs = []
    if score:
        for c in chars:
            if c['music'] and c['c'].isdigit() and score['ys'][0] - 2 < c['y'] < score['ys'][-1] + 3:
                sigs.append(c)
    out = []
    for a, b in zip(edges, edges[1:]):
        x0, x1 = a[-1], b[0]
        if x1 - x0 < 9 * u:
            continue
        bar = {'x0': x0, 'x1': x1}
        inside = [c for c in sigs if x0 - 3 * u < c['x'] < x1]
        if inside:
            rows = defaultdict(list)
            for c in inside:
                rows[round(c['y'] / (3 * u))].append(c)
            rows = [''.join(c['c'] for c in sorted(v, key=lambda c: c['x'])) for _, v in sorted(rows.items())]
            if len(rows) == 2 and int(rows[1]) in (2, 4, 8, 16) and 0 < int(rows[0]) <= 16:
                bar['meter'] = (int(rows[0]), int(rows[1]))
        if score and any(c['music'] and c['c'] in 'JB' and x0 < c['x'] < x1 and score['ys'][0] < c['y'] < score['ys'][-1] for c in chars):
            bar.setdefault('meter', (4, 4))
        def dotted(lo, hi):
            return len([d for d in dots if lo < d[0] < hi and top < d[1] < bottom]) >= 2
        bar['open'] = dotted(a[-1], a[-1] + 8 * u)
        bar['close'] = dotted(b[0] - 8 * u, b[0])
        if bar['close']:
            times = [w for w in words if re.fullmatch(r'\(?(?:[xX]\s?\d{1,2}|\d{1,2}\s?[xX]|Play \d+ times)\)?', w['text'].strip()) and abs(w['x'] - x1) < 40 * u and top - 100 * u < w['y'] < bottom + 20 * u]
            bar['times'] = max(2, min(16, int(re.search(r'\d+', times[0]['text'])[0]))) if times else 2
        own = [i for i in items if x0 - 1 < i['x'] < x1 + 1]
        notes = [f for f in frets if x0 - 1 < f['x'] < x1 + 1]
        cols = []
        for f in sorted((n for n in notes if not n['grace']), key=lambda n: n['x']):
            if cols and f['x'] - cols[-1]['x'] < 3.4 * u:
                cols[-1]['notes'].append(f)
            else:
                cols.append({'x': f['x'], 'notes': [f], 'items': []})
        for i in sorted(own, key=lambda i: i['x']):
            near = min(cols, key=lambda c: abs(c['x'] - i['x']), default=None)
            if near and abs(near['x'] - i['x']) < 5 * u:
                near['items'].append(i)
            else:
                cols.append({'x': i['x'], 'notes': [], 'items': [i]})
        cols.sort(key=lambda c: c['x'])
        for g in (n for n in notes if n['grace']):
            after = next((c for c in cols if c['x'] > g['x'] - 1), None)
            if after:
                after.setdefault('grace', []).append(g)
        # A bracketed number without its own notehead is a trill or bend target.
        if any(c['items'] for c in cols):
            cols = [c for c in cols if c['items'] or not all(n['held'] for n in c['notes'])]
        for c in cols:
            c['ring'] = any(p <= c['x'] <= q for p, q in ring)
            c['palm'] = any(p <= c['x'] <= q for p, q in palm)
        for w in between:
            if re.fullmatch(r'(?:Full|(?:\d\s?)?[134]/[24]|\d)', w['text'].strip()) and w['y'] < bottom and not w['italic'] and w['size'] > 6.8 * u and not any(abs(w['y'] - w['size'] * .36 - y) < gap * .36 for y in ys):
                left = [c for c in cols if w['x'] - 16 * u < c['x'] < w['x'] + 9 * u and c['notes']]
                if left and x0 < w['x'] < x1 + 4 * u:
                    left[-1]['tech'] = 'bend'
        for x in legato:
            left = [c for c in cols if c['x'] < x + 3 * u and c['notes']]
            if left and x < x1:
                left[-1]['tech'] = 'legato'
        for s in slides:
            sx = min(s[0], s[2])
            left = [c for c in cols if c['x'] < sx + 1.5 * u and c['notes']]
            if left and x0 < sx < x1:
                left[-1]['tech'] = 'slide'
        block = [b2 for b2 in blocks if score and x0 < b2[0] and b2[2] < x1 and b2[2] - b2[0] > 16 * u and b2[3] - b2[1] > 2.6 * u and score['ys'][0] - 1 < b2[1] < score['ys'][-1]]
        if block and not notes:
            count = ''.join(c['c'] for c in sorted((c for c in chars if c['music'] and c['c'].isdigit() and x0 < c['x'] < x1 and c['y'] < score['ys'][0] + 1 and c['y'] > score['ys'][0] - 25 * u), key=lambda c: c['x']))
            bar['many'] = min(int(count), 200) if count else 1
        bar['cols'] = cols
        bar['brackets'] = [k for k in brackets if x0 - 4 * u < k[0] and k[1] < x1 + 4 * u]
        bar['u'] = u
        out.append(bar)
    return out


def _spans(words, hs, u, pattern):
    """'let ring - - - |' and 'P.M. - - |' ranges."""
    out = []
    for w in words:
        if not re.match(pattern, w['text'].strip(), re.I):
            continue
        end = w['x1']
        for h in sorted((h for h in hs if abs(h[2] - (w['y'] - 2 * u)) < 3.2 * u and h[1] - h[0] < 8 * u and h[0] > w['x1'] - 2 * u)):
            if h[0] - end > 9 * u:
                break
            end = max(end, h[1])
        out.append((w['x'] - 3 * u, end + 3 * u))
    return out


def _loose(bar):
    cols = _scaled(bar['cols'], bar.get('brackets'), 3 * bar.get('u', 1), True)
    return sum((min(i['n'] for i in c['items']) for c in cols), F(0)) if cols and all(c['items'] for c in cols) else None


def solve_bars(systems):
    """Apply running time signatures and place every column in time."""
    meter = (4, 4)
    stats = Counter()
    every = [b for sy in systems for st in sy['staves'] for b in st['bars']]
    if not any('meter' in b for b in every):
        # No time signature is printed: use the one most bars add up to.
        trial = [b for b in every if b['cols'] and all(c['items'] for c in b['cols'])][:80]
        best = max([(4, 4), (3, 4), (2, 4), (6, 8), (12, 8), (5, 4)], key=lambda m: sum(_solve_bar(b, F(m[0] * 4, m[1]))[1] is True for b in trial))
        meter = best
    first = True
    for sy in systems:
        for n in range(max(len(st['bars']) for st in sy['staves'])):
            peers = [st['bars'][n] for st in sy['staves'] if n < len(st['bars'])]
            for p in peers:
                if 'meter' in p:
                    meter = p['meter']
                    break
            for p in peers:
                p['meter'] = meter
                size = F(meter[0] * 4, meter[1])
                p['size'] = size
                cols = p['cols']
                if len(cols) == 1 and cols[0]['items'] and cols[0]['items'][0].get('bar') and not cols[0]['notes']:
                    p['times_at'], p['exact'] = [F(0)], True
                else:
                    p['times_at'], p['exact'] = _solve_bar(p, size)
                    if p['exact'] not in (True, False):
                        p['size'], p['exact'] = p['exact'], True
                if first and not p['exact'] and _loose(p) and _loose(p) < size:
                    p['size'] = _loose(p)
                    p['times_at'], p['exact'] = _solve_bar(p, p['size'])
                    p['pickup'] = p['exact']
                if any(c['notes'] for c in cols):
                    stats['exact' if p['exact'] else 'est'] += 1
            if len({p['size'] for p in peers}) > 1 and not first:
                size = max(p['size'] for p in peers)
                for p in peers:
                    if p['size'] != size and p['cols'] and any(c['notes'] for c in p['cols']) and p['exact']:
                        size = min(size, p['size'])
                for p in peers:
                    if p['size'] != size:
                        p['size'] = size
                        p['times_at'], got = _solve_bar(p, size)
                        p['exact'] = got is True
            if first and any(p.get('pickup') for p in peers):
                size = max(p['size'] for p in peers if p.get('pickup'))
                for p in peers:
                    p['size'] = size
            first = False
        for row in sy['slash']:
            row['bars'] = []
            for bar in sy['staves'][0]['bars']:
                items = sorted((i for i in row['items'] if bar['x0'] - 1 < i['x'] < bar['x1'] + 1), key=lambda i: i['x'])
                cols = []
                for i in items:
                    if cols and i['x'] - cols[-1]['x'] < 3 * sy['unit']:
                        cols[-1]['items'].append(i)
                    else:
                        cols.append({'x': i['x'], 'notes': [], 'items': [i]})
                b = {'x0': bar['x0'], 'x1': bar['x1'], 'u': sy['unit'], 'cols': cols, 'size': bar['size'], 'brackets': [k for k in row['brackets'] if bar['x0'] < k[0] < bar['x1']]}
                b['times_at'], b['exact'] = _solve_bar(b, bar['size'])
                b['exact'] = b['exact'] is True
                if cols:
                    stats['slash' if b['exact'] else 'slash-est'] += 1
                row['bars'].append(b)
    return stats
