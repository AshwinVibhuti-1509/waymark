"""Run from the trial root after Playwright. Requires pypdfium2, Pillow and project jsqr."""
import json
from collections import Counter
from pathlib import Path
import re
import subprocess
import sys

import pypdfium2 as pdf

# Only feed raster pixels to the decoder. Neither SVG labels nor PDF text supply its answer.
DECODE = """
const jsQR = require('jsqr')
const raw = require('node:fs').readFileSync(0)
const [w,h] = process.argv.slice(1).map(Number)
const result = jsQR(new Uint8ClampedArray(raw), w, h, {inversionAttempts:'dontInvert'})
process.stdout.write(result?.data ?? '')
"""


def require(ok, reason):
    if not ok:
        raise ValueError(reason)


def compact(text):
    return re.sub(r'\s+', '', text).casefold()


def verify(folder, profile, mode, count, project):
    paths = list(folder.glob(f'*-{profile}/{mode}.pdf'))
    require(len(paths) == 1, f'Expected one {profile} {mode} PDF')
    path = paths[0]
    manifest = json.loads(path.with_suffix('.json').read_text(encoding='utf8'))
    rows = manifest['manifest']
    keys = [row['id'] for row in rows]
    private = [token for team in project['teams'] for token in
               [team['name'], team['id'], *(m['displayName'] for m in team['members'])]]
    doc = pdf.PdfDocument(path)
    require(len(doc) == len(rows) == len(set(keys)) == count, f'Bad inventory {path}')
    removals = set()
    decoded = []
    for i, row in enumerate(rows):
        where = f'{path.name} page {i+1} {profile}'
        page = doc[i]
        width, height = page.get_size()
        require(abs(width - 595) < 3 and abs(height - 842) < 3, where + ' not A4')
        text = compact(page.get_textpage().get_text_bounded())
        key = row['id']
        require(compact(key) in text and 'compiler' in text, where + ' ID or footer absent')
        require(not any(compact(s) in text for s in private), where + ' roster leak')
        for label, n in Counter(row['labels']).items():
            require(text.count(compact(label)) >= n, where + ' missing ' + label)
        if row['status'] == 'obsolete':
            removals.add(key)
            require('removefromwall' in text and 'takeitdown' in text, where + ' missing removal instructions')
        elif mode == 'delta':
            require('reprint' in text, where + ' missing replacement instruction')
        if mode == 'posters' or (':checkpoint:' in key and key not in removals):
            checkpoint = key.split(':')[-1]
            bitmap = page.render(scale=1.6)
            image = bitmap.to_pil().convert('RGBA')
            url = subprocess.run(['node', '-e', DECODE, *map(str, image.size)], input=image.tobytes(),
                                 capture_output=True, check=True).stdout.decode()
            expected = manifest['origin'] + '/#/go/' + project['event']['id'] + '/at/' + checkpoint
            require(url == expected, where + ' wrong or unreadable QR')
            decoded.append(checkpoint)
        page.close()
    doc.close()
    if mode in ('full', 'posters'):
        require(sorted(decoded) == sorted(c['id'] for c in project['event']['checkpoints']), 'Checkpoint omission')
    require(len(removals) == (6 if mode == 'delta' else 0), 'Removal count mismatch')
    print(profile, mode, count, 'pages,', len(decoded), 'decoded,', len(removals), 'removals')
    return set(keys), len(decoded)


def main():
    root = Path(sys.argv[1])
    project = json.loads(Path('src/demo/waymark-demo-project.json').read_text(encoding='utf8'))
    for profile in ['desktop', 'mobile']:
        full, _ = verify(root, profile, 'full', 44, project)
        delta, _ = verify(root, profile, 'delta', 17, project)
        require(delta <= full, 'Unexpected changed sign ID')
        verify(root, profile, 'posters', 6, project)


if __name__ == '__main__':
    main()
