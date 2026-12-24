"""Verify owner-confirmed rows and provenance in a temporary rebuild. Read-only on the checkout."""
import csv
import json
import math
from pathlib import Path
import shutil
import subprocess
import tempfile

campus = Path('examples/campus/rvce-confirmed')

def rows(name):
    with (campus / name).open(encoding='utf-8', newline='') as f:
        return list(csv.DictReader(f))

def git(*args):
    return subprocess.check_output(['git', *args], encoding='utf-8').splitlines()

places = {row['id']: row for row in rows('places.csv')}
edges = rows('connections.csv')
geometry = json.loads((campus / 'geometry.json').read_text(encoding='utf-8'))
source = json.loads((campus / 'osm-extract.json').read_text(encoding='utf-8'))
assert geometry['attributionUrl'] == 'https://www.openstreetmap.org/copyright'
assert geometry['attribution'] == source['attribution'] == '© OpenStreetMap contributors'
assert geometry['retrieved'] == source['retrieved']
assert geometry['licence'] == source['licence'] and 'ODbL' in source['licence']
assert source['source'] == 'https://www.openstreetmap.org'
assert len(places) == 45 and len(edges) == 48
assert all(r['visitor_access'] == 'yes' and not (r['latitude'] or r['longitude']) for r in places.values())
assert set(geometry['courses']) <= {e['id'] for e in edges}
assert {int(e['id'].split('-')[1]) for e in edges} == set(range(1, 21))
assert {r['id'] for r in places.values() if r['kind']=='entrance' and 'library' in r['name'].lower()} == {'new-library'}

def position(key):
    return tuple(float(places[key][axis]) for axis in ('map_x','map_y'))

for e in edges:
    number = int(e['id'].split('-')[1])
    assert e['status'] == 'open' and e['direction'] == 'both'
    assert 'Owner,' in e['verified_basis'] and f'path {number} ' in e['verified_basis']
    assert not e['distance_m']
    line = [position(e['from']), *((p['x'],p['y']) for p in geometry['courses'].get(e['id'], [])), position(e['to'])]
    # Half-metre drawing units. Endpoints rounded to tenths and estimates to whole metres.
    length = sum(math.dist(a,b) for a,b in zip(line,line[1:])) / 2
    assert abs(length-float(e['rough_length_m'])) < 0.5+0.071*(len(line)-1), (e['id'],length)
    if number == 20:
        assert (e['from'],e['to']) == ('library-fork','new-library')
        assert 'walked and open' in e['verified_basis']

with tempfile.TemporaryDirectory() as folder:
    root = Path(folder)
    for name in ['build.mjs','osm-extract.json','points.json','places.csv','connections.csv']:
        shutil.copyfile(campus/name,root/name)
    subprocess.run(['node',str(root/'build.mjs')], check=True)
    for name in ['geometry.json','connections.csv','places.csv']:
        assert (root/name).read_text(encoding='utf-8') == (campus/name).read_text(encoding='utf-8'), name
print('Verified all paths, weights and rebuilt tables and drawing from the recorded extract.')

def obsolete(path):
    return 'rvce-schematic-project' in path or '/wm-05x/' in path
assert not any(map(obsolete,git('ls-files')))
for file in Path('dist').rglob('*'):
    if file.is_file():
        raw = file.read_bytes()
        for marker in [b'rvce-schematic-project', b'firsthand qualitative layout', b'RVCE-Campus-Model', b'scribd.com/document/691449364']:
            assert marker not in raw, (file,marker)
print('No known obsolete schematic files in index or matching source markers in dist.')
for revision in ['main','HEAD']:
    matches = [line for line in git('rev-list','--objects',revision) if obsolete(line)]
    print(revision,'historical schematic objects:',len(matches))
    if matches:
        print('DO NOT PUBLISH THIS HISTORY:',matches[0])

# Full enumeration is feasible here because the confirmed network has few cycles.
costs = {e['id']: int(e['rough_length_m']) for e in edges}
walks = []
def visit(node, seen, path):
    if node == 'new-library':
        walks.append((sum(costs[e] for e in path), len(path), path))
        return
    for edge in edges:
        if node not in (edge['from'], edge['to']):
            continue
        other = edge['to'] if node == edge['from'] else edge['from']
        if other not in seen:
            visit(other, seen | {other}, path + [edge['id']])

visit('main-entrance', {'main-entrance'}, [])
walks.sort()
best, _, winner = walks[0]
print('Main Entrance to New Library:', len(walks), 'simple paths. Best edges:', winner)
for total, hops, path in walks:
    common = sum(costs[e] for e in path if e in winner)
    print('cost', total, 'edges', hops, 'shared with best', common,
          'stretch cap exceeded', 2*total > 3*best, 'overlap cap exceeded', 10*common > 7*best)
# Price each departure against an independent all-pairs dynamic program.
dist = {(i,j): 0 if i == j else math.inf for i in places for j in places}
adjacent = {}
for e in edges:
    a,b = e['from'],e['to']
    dist[a,b] = dist[b,a] = min(dist[a,b], costs[e['id']])
    adjacent[a,e['id']] = b
    adjacent[b,e['id']] = a
for k in places:
    for i in places:
        for j in places:
            dist[i,j] = min(dist[i,j], dist[i,k]+dist[k,j])
assert best == dist['main-entrance','new-library']
assert all(path[-1] == 'path-20-1' for _,_,path in walks)
for total, _, path in walks[1:]:
    if total*2 > best*3 or 10*sum(costs[e] for e in path if e in winner) > 7*best:
        continue
    here = start = 'main-entrance'
    part = 0
    excessive = []
    for eid in path:
        after = adjacent[here,eid]
        if eid in winner:
            if 2*part > 3*dist[start,here]:
                excessive.append((start,here,part,dist[start,here]))
            start,part = after,0
        else:
            part += costs[eid]
        here = after
    print(total, 'excessive departures (from, to, actual, cheapest)', excessive)
    assert excessive, 'Investigate an additional eligible route'
