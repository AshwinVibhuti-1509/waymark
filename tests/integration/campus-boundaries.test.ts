import { readFileSync } from 'node:fs';
import { expect, test } from 'vitest';
import { LIMITS } from '../../src/contracts';
import { findRoute, importCampus } from '../../src/core';
import { campus, details, header, lane, places, query } from '../fixtures/bay';

function lengths(measured: string, estimate: string) {
  return [header, lane('ab').replace(',100,,open', ',' + measured + ',' + estimate + ',open')].join('\n');
}

for (const column of ['distance_m', 'rough_length_m']) {
  for (const value of ['-0.01', '0', 'NaN', '1e999', '9'.repeat(310), String(LIMITS.measurement + 1)]) {
    test('reject ' + column + ' = ' + value.slice(0, 14), () => {
      const connections = column === 'distance_m' ? lengths(value, '') : lengths('', value);
      expect(importCampus({ places, connections }, details).ok).toBe(false);
    });
  }
}

for (const [measured, estimated, weight, basis] of [
  ['', '', 1, 'equal'],
  ['0.25', '', 1, 'measured'],
  ['', '0.25', 1, 'estimated'],
  ['12.5', '', 13, 'measured'],
  ['', '12.5', 13, 'estimated'],
  [String(LIMITS.measurement), '', LIMITS.measurement, 'measured'],
  ['', String(LIMITS.measurement), LIMITS.measurement, 'estimated'],
] as const) {
  test('optional lengths ' + basis + ' at cost ' + weight, () => {
    const data = campus(lengths(measured, estimated));
    expect(data.costBasis).toBe(basis);
    const route = findRoute(data.model, query('a', 'b'));
    expect(route).toMatchObject({
      status: 'found', totalCost: weight,
      distance: measured ? { status: 'measured', value: Number(measured) } : { status: 'not-measured' },
    });
  });
}

test('measured distance cannot hide a negative estimate', () => {
  expect(importCampus({ places, connections: lengths('100', '-12') }, details).ok).toBe(false);
});

test('RVCE file grants no visitor access and contains no surveyed links', () => {
  const read = (file: string) => readFileSync('examples/campus/rvce/' + file + '.csv', 'utf8');
  const result = importCampus({ places: read('places'), connections: read('connections') }, details);
  expect(read('connections').trim().split(/\r?\n/)).toEqual([header]);
  if (result.ok) {
    expect(result.event.venue.edges).toHaveLength(0);
    expect(result.event.destinations).toHaveLength(0);
    expect(result.event.checkpoints).toHaveLength(0);
  } else {
    expect(result.issues.some(issue => issue.severity === 'error')).toBe(true);
  }
});

test('blank access drops an otherwise surveyed shortcut and its destination', () => {
  const result = importCampus({
    places: places.replace('Door,Pier,yes', 'Door,Pier,'),
    connections: [header, lane('ab'), lane('bc'), lane('ac', 220)].join('\n'),
  }, details);
  if (!result.ok) throw Error(JSON.stringify(result.issues));
  expect(result.event.venue.edges.map(e => e.id)).toEqual(['ac']);
  expect(result.omitted).toContainEqual({table: 'places', id: 'b', reason: 'visitor-access-not-stated'});
  expect(result.event.destinations.some(d => d.nodeId === 'b')).toBe(false);
});

function editGate(column: string, value: string) {
  const lines = places.split('\n');
  const before = lines[1]!.split(',');
  const i = lines[0]!.split(',').indexOf(column);
  if (i < 0) throw Error(column);
  before[i] = value;
  lines[1] = before.join(',');
  return lines.join('\n');
}
for (const [column, value] of [
  ['latitude', '90.001'], ['longitude', '-180.01'], ['accuracy_m', '0'],
  ['qr_facing', '360'], ['qr_facing', '-0.1'], ['map_x', String(LIMITS.coordinate + 1)],
] as const) {
  test('reject out-of-range ' + column + ' ' + value, () => {
    const result = importCampus({places: editGate(column, value), connections: lengths('', '')}, details);
    expect(result.ok).toBe(false);
    if (!result.ok) expect(result.issues.some(i => i.path.includes(column))).toBe(true);
  });
}

test('empty optional facing remains unknown', () => {
  const result = importCampus({places: editGate('qr_facing', ''), connections: lengths('', '')}, details);
  if (!result.ok) throw Error(JSON.stringify(result.issues));
  expect(result.event.checkpoints.find(c => c.nodeId === 'a')?.facing).toBeNull();
});
