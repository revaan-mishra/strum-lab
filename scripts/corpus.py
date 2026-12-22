#!/usr/bin/env python3
"""Local PDF corpus → reviewed Strum Lab chord sketches. Never uses a network."""
import argparse
import hashlib
import json
import re
import shutil
import subprocess
import sys
import tempfile
import unicodedata
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
TAB = re.compile(r'^[eBGDAE]?\|[-0-9 |]+$')
CHORD = re.compile(r'^[A-G][#b]?(?:m|maj|min|dim|aug|sus|add|\d|/|[#bA-G])+?$|^[A-G]$')

def supported_chords():
    source = (ROOT / 'web/music.js').read_text()
    source = source.split('const positions = {', 1)[1].split('\n  };', 1)[0]
    matches = re.findall(r'^\s*(?:"([^"]+)"|([A-Za-z][A-Za-z0-9]*)):\s*\[', source, re.M)
    return {quoted or bare for quoted, bare in matches}


def parse_text(text, chords=None):
    """Keep supported chord-only lines and complete plain six-string tab blocks."""
    text = unicodedata.normalize('NFC', text).replace('♯', '#').replace('♭', 'b')
    chords = chords or supported_chords()
    output, warnings, pending = [], [], []
    events = 0
    def flush_tab():
        nonlocal events
        if not pending:
            return
        if len(pending) % 6:
            raise ValueError('Incomplete six-string tab block')
        for at in range(0, len(pending), 6):
            block = pending[at:at+6]
            bodies = []
            for i, line in enumerate(block):
                label, body = line.split('|', 1)
                if label and label.upper() != 'EBGDAE'[i]:
                    raise ValueError('Tab string order must be high e, B, G, D, A, low E')
                bodies.append(re.sub(r'\s', '', body))
            if len(set(map(len, bodies))) != 1:
                raise ValueError('Tab columns are not aligned')
            hits = [(m.start(), int(m.group())) for b in bodies for m in re.finditer(r'\d+', b)]
            if not hits or any(f > 24 for _, f in hits):
                raise ValueError('Empty tab or fret above 24')
            events += len(set(p for p, _ in hits))
            output.extend([f'[Tab {len(output)+1}]', *block])
        pending.clear()
    for raw in text.replace('\r', '').replace('\f', '\n').splitlines():
        line = raw.strip()
        if TAB.fullmatch(line):
            pending.append(line)
            continue
        flush_tab()
        if re.match(r'^[eBGDAE]?\|', line):
            raise ValueError('Unsupported tab notation (techniques or damaged extraction); review original')
        bracketed = re.findall(r'\[([^\]]+)\]', line)
        if bracketed and all(v in chords for v in bracketed):
            output.extend([f'[Chords {len(output)+1}]', ' '.join(bracketed)])
            events += len(bracketed)
            continue
        tokens = [v for v in re.split(r'[\s|,]+', line) if v]
        if tokens and all(v in chords for v in tokens):
            output.extend([f'[Chords {len(output)+1}]', ' '.join(tokens)])
            events += len(tokens)
        elif tokens and all(CHORD.fullmatch(v) for v in tokens) and any(v in chords for v in tokens):
            raise ValueError('Unsupported chord: ' + ', '.join(v for v in tokens if v not in chords))
        elif line:
            warnings.append('Non-chart text omitted; inspect retained extraction and original PDF.')
    flush_tab()
    if not events:
        raise ValueError('No supported text chart; scanned notation needs manual transcription')
    chart = '\n'.join(output)
    if events > 6000 or len(chart) > 100000:
        raise ValueError('Chart exceeds app import limits; split manually')
    return chart, sorted(set(warnings))

def extract(pdf, ocr=False):
    if not shutil.which('pdftotext'):
        raise RuntimeError('pdftotext is required (macOS: brew install poppler)')
    def run(path):
        result = subprocess.run(['pdftotext', '-layout', '-enc', 'UTF-8', str(path), '-'], capture_output=True, timeout=180)
        if result.returncode:
            raise ValueError('PDF extraction failed: ' + result.stderr.decode(errors='replace')[:300])
        return result.stdout.decode('utf-8', errors='replace')
    text = run(pdf)
    if len(text.strip()) < 20 and ocr:
        if not shutil.which('ocrmypdf'):
            raise RuntimeError('--ocr requires locally installed ocrmypdf and its local OCR dependencies')
        with tempfile.TemporaryDirectory(prefix='strum-ocr-') as temp:
            target = Path(temp) / 'ocr.pdf'
            subprocess.run(['ocrmypdf', '--skip-text', '--output-type', 'pdf', str(pdf), str(target)], check=True, capture_output=True, timeout=600)
            text = run(target)
    return text

def convert(folder, output, ocr=False):
    folder, output = Path(folder).expanduser().resolve(), Path(output).expanduser().resolve()
    if not folder.is_dir():
        raise ValueError('Corpus folder does not exist: ' + str(folder))
    if output.exists():
        raise ValueError('Output already exists; choose a new output folder to preserve prior results')
    output.mkdir(parents=True)
    (output / 'extracted').mkdir()
    report = {'source': str(folder), 'ocrEnabled': ocr, 'files': [], 'notice': 'Local private review material. No files uploaded. Timing is unknown.'}
    songs, seen_pdf, seen_chart = [], {}, {}
    pdfs = sorted((p for p in folder.rglob('*') if p.is_file() and p.suffix.lower() == '.pdf' and output not in p.parents), key=lambda p: str(p).casefold())
    for pdf in pdfs:
        row = {'source': str(pdf.relative_to(folder))}
        report['files'].append(row)
        try:
            digest = hashlib.sha256(pdf.read_bytes()).hexdigest()
            row['sha256'] = digest
            if digest in seen_pdf:
                row.update(status='duplicate-pdf', duplicateOf=seen_pdf[digest]); continue
            seen_pdf[digest] = row['source']
            text = extract(pdf, ocr)
            extracted = 'extracted/' + digest + '.txt'
            (output / extracted).write_text(text, encoding='utf-8')
            row['extraction'] = extracted
            row['pages'] = max(1, len(text.split('\f')) - (1 if text.endswith('\f') else 0))
            row['pageRange'] = [1, row['pages']]
            row['interpretation'] = 'One PDF → one sketch, filename title; books may contain multiple songs. Review and split manually.'
            row['metadataCandidates'] = [line.strip()[:300] for line in text.splitlines() if re.search(r'\b(capo|tuning|tempo|bpm|title|artist)\b', line, re.I)][:30]
            if re.search(r'\b(book|anthology|songbook|collection)\b', pdf.stem, re.I) or len(set(v.strip().casefold() for v in re.findall(r'^\s*(?:title|song)\s*:\s*(.+)$', text, re.I | re.M))) > 1:
                raise ValueError('Possible multi-song book: extracted all pages, but split and title individual songs before conversion')
            tuning_lines = [line for line in text.splitlines() if re.search(r'\btuning\s*:', line, re.I)]
            if any(not re.search(r'\bstandard\b|E\s*A\s*D\s*G\s*B\s*E', line, re.I) for line in tuning_lines):
                raise ValueError('Nonstandard or ambiguous tuning: review and transcribe manually')
            chart, warnings = parse_text(text)
            row['partial'] = bool(warnings)
            row['reviewRequired'] = True
            capos = set(int(v) for v in re.findall(r'\bcapo\s*[:=]?\s*(\d{1,2})\b', text, re.I))
            bpms = set(int(v) for v in re.findall(r'\b(?:bpm|tempo)\s*[:=]?\s*(\d{2,3})\b', text, re.I))
            bpms.update(int(v) for v in re.findall(r'\b(\d{2,3})\s*bpm\b', text, re.I))
            capo = next(iter(capos)) if len(capos) == 1 and max(capos) <= 12 else None
            speed = next(iter(bpms)) if len(bpms) == 1 and 30 <= max(bpms) <= 260 else 80
            unit = 0.5 if '[Tab ' in chart else 4
            if unit == 0.5 and '[Chords ' in chart:
                lines = chart.splitlines()
                for i, line in enumerate(lines[:-1]):
                    if line.startswith('[Chords '):
                        lines[i+1] = ' '.join(chord + '/4' for chord in lines[i+1].split())
                chart = '\n'.join(lines)
            titles = list(dict.fromkeys(v.strip() for v in re.findall(r'^\s*(?:title|song)\s*:\s*(.+)$', text, re.I | re.M)))
            artists = list(dict.fromkeys(v.strip() for v in re.findall(r'^\s*(?:artist|by)\s*:\s*(.+)$', text, re.I | re.M)))
            name = titles[0] if len(titles) == 1 else pdf.stem
            artist = artists[0] if len(artists) == 1 else 'Local PDF corpus'
            if row['metadataCandidates']:
                warnings.append('Metadata retained in report. Only unambiguous numeric BPM/capo and explicit standard tuning are applied; verify metadata manually.')
            chart_hash = hashlib.sha256(json.dumps([unicodedata.normalize('NFC', name).casefold(), unicodedata.normalize('NFC', artist).casefold(), chart, capo, speed, unit, 'Standard'], ensure_ascii=False).encode()).hexdigest()
            if chart_hash in seen_chart:
                row.update(status='duplicate-chart', duplicateOf=seen_chart[chart_hash]); continue
            seen_chart[chart_hash] = row['source']
            note = 'PDF text sketch; timing unknown. Unspecified tempo defaults to 80 BPM; chord-only sketches use 4 beats/event and tabs use 0.5 beats/event as editable practice placeholders, not transcribed rhythm. Check all chords/frets against the PDF. Lyrics and non-chart text omitted.'
            songs.append({'id': 'corpus-' + chart_hash[:24], 'name': name, 'by': artist, 'text': chart, 'speed': speed, 'unit': unit, 'quality': 'Chord sketch', 'sourceName': row['source'], 'importNotes': note})
            if capo is not None:
                songs[-1]['capo'] = capo
            if tuning_lines:
                songs[-1]['tuning'] = 'Standard'
            row.update(status='sketch-ready-for-review', warnings=warnings, songId=songs[-1]['id'])
        except Exception as error:
            row.update(status='needs-review', reason=str(error), reviewRequired=True, partial=True)
    report['summary'] = {key: sum(r['status'] == key for r in report['files']) for key in ['sketch-ready-for-review', 'needs-review', 'duplicate-pdf', 'duplicate-chart']}
    (output / 'Strum-Lab-Corpus.json').write_text(json.dumps({'format': 'SL2', 'songs': songs, 'history': [], 'marks': []}, indent=2, ensure_ascii=False) + '\n')
    # Bounded chunks ease review/import; browser storage remains a total quota.
    chunks, current, size = [], [], 0
    for song in songs:
        weight = len(json.dumps(song, ensure_ascii=False).encode('utf-8'))
        if current and size + weight > 400000:
            chunks.append(current); current, size = [], 0
        current.append(song); size += weight
    if current:
        chunks.append(current)
    report['importFiles'] = []
    for i, chunk in enumerate(chunks, 1):
        name = f'Strum-Lab-Corpus-part-{i:04d}.json'
        (output / name).write_text(json.dumps({'format': 'SL2', 'songs': chunk, 'history': [], 'marks': []}, ensure_ascii=False) + '\n')
        report['importFiles'].append(name)
    report['backupBytes'] = (output / 'Strum-Lab-Corpus.json').stat().st_size
    report['storageWarning'] = 'Browser localStorage has a shared, browser-dependent total quota. Chunking does not increase it. Import a selected subset; export existing data first. Full backup may not fit.'
    (output / 'report.json').write_text(json.dumps(report, indent=2, ensure_ascii=False) + '\n')
    (output / 'READ-ME.txt').write_text('PRIVATE LOCAL CORPUS\nReview report.json, extracted text, and original PDFs before practice.\nIn Strum Lab: Local data and backups → Merge backup → Strum-Lab-Corpus.json.\nBounded part files allow selected imports; all parts together may exceed browser storage. Export existing app data first.\nOne PDF is one sketch; manually split books or multi-song PDFs. All page text is considered.\nEvery song is a Chord sketch. Tempo and event lengths are practice placeholders.\nImage-only or complex notation is not transcribed. OCR is opt-in and may misread frets.\nDo not publish this folder or add it to the application/repository.\n')
    return report

def main():
    parser = argparse.ArgumentParser(description=__doc__, epilog='Default input: ~/Downloads/Guitar Tabs Corpus. Output stays beside that folder, never in the app. Install pdftotext with: brew install poppler. Review report.json before merging the single backup in the app.')
    parser.add_argument('folder', nargs='?', default=str(Path.home() / 'Downloads/Guitar Tabs Corpus'))
    parser.add_argument('--output', help='New private output directory (must not exist)')
    parser.add_argument('--ocr', action='store_true', help='Opt in to local ocrmypdf for PDFs with almost no extracted text; requires installed local OCR tools; review every result')
    args = parser.parse_args()
    folder = Path(args.folder).expanduser()
    output = args.output or str(folder.parent / (folder.name + ' - Strum Lab Import'))
    try:
        report = convert(folder, output, args.ocr)
    except Exception as error:
        parser.exit(1, str(error) + '\n')
    print(json.dumps(report['summary'], indent=2))
    print('Private output:', output)
    return 0 if report['files'] else 2

if __name__ == '__main__':
    sys.exit(main())
