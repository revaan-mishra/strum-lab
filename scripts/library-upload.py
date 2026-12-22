#!/usr/bin/env python3
"""Put the converted library in your own private GitHub repository, using the gh CLI."""
import argparse
import base64
import gzip
import json
import subprocess
import sys
from pathlib import Path

NAME = 'Strum-Lab-Library.json.gz'
DEFAULT = Path.home() / 'Downloads/Guitar Tabs Corpus - Strum Lab Import' / NAME


def gh(*args, body=None):
    return subprocess.run(['gh', *args], input=body, capture_output=True, text=True)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('repo', help='owner/name of a private repository')
    parser.add_argument('--library', type=Path, default=DEFAULT)
    parser.add_argument('--create', action='store_true', help='create the repository, private, if it is missing')
    args = parser.parse_args()
    try:
        raw = args.library.expanduser().read_bytes()
        data = json.loads(gzip.decompress(raw))
        if data['format'] != 'SL2' or not data['songs']:
            raise ValueError
    except (OSError, EOFError, ValueError, KeyError, TypeError):
        sys.exit(f'No usable library at {args.library}. Run scripts/corpus.py first.')

    about = gh('api', f'repos/{args.repo}')
    if about.returncode and 'HTTP 404' in about.stderr and args.create:
        made = gh('repo', 'create', args.repo, '--private')
        if made.returncode:
            sys.exit(made.stderr.strip())
        about = gh('api', f'repos/{args.repo}')
    if about.returncode:
        sys.exit(about.stderr.strip() or 'GitHub could not be reached.')
    # Checked on every upload: a repository can be made public later.
    if json.loads(about.stdout).get('private') is not True:
        sys.exit(f'{args.repo} is public. Nothing was uploaded.')

    path = f'repos/{args.repo}/contents/{NAME}'
    body = {'message': 'Update song library', 'content': base64.b64encode(raw).decode()}
    current = gh('api', path)
    if current.returncode == 0:
        body['sha'] = json.loads(current.stdout)['sha']
    elif 'HTTP 404' not in current.stderr:
        sys.exit(current.stderr.strip())
    sent = gh('api', '--method', 'PUT', path, '--input', '-', body=json.dumps(body))
    if sent.returncode:
        sys.exit(sent.stderr.strip())
    print(f'{len(data["songs"])} parts are in {args.repo} (private).')


if __name__ == '__main__':
    main()
