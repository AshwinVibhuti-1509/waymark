import { test, expect } from 'vitest';
import * as core from '../../src/core';
import { project, cp } from '../fixtures/independent';
import raw from '../fixtures/quartz.json';
import { asId, type TeamId } from '../../src/contracts';
import { largeDocument } from '../fixtures/large';
const time = '2027-01-01T09:00:00Z';

const text = JSON.stringify(raw);
function reject(input: string, code: string) {
  const result = core.parseProject(input);
  expect(result.ok).toBe(false);
  expect(result.issues).toContainEqual(expect.objectContaining({ severity: 'error', code }));
}
for (const [name, input, code] of [
  ['broken', '{', 'malformed-json'],
  ['future', text.replace('"schemaVersion":1', '"schemaVersion":42'), 'unsupported-version'],
  ['negative', text.replace('"cost":1', '"cost":-1'), 'invalid-shape'],
  ['infinite cost', text.replace('"cost":1', '"cost":1e999'), 'invalid-shape'],
  ['infinite coordinate', text.replace('"x":10', '"x":-1e999'), 'invalid-shape'],
  ['oversized', text.padEnd(2000001), 'too-large'],
  ['UTF8 byte limit', largeDocument(), 'too-large'],
] as const)
  test(name, () => reject(input, code));

const edits: [string, (p: typeof raw) => void, string][] = [
  ['duplicate node', (p) => p.event.venue.nodes.push(p.event.venue.nodes[0]!), 'duplicate-id'],
  ['duplicate edge', (p) => p.event.venue.edges.push(p.event.venue.edges[0]!), 'duplicate-id'],
  ['dangling edge', (p) => (p.event.venue.edges[0]!.from = 'absent'), 'missing-reference'],
  ['destination', (p) => (p.event.destinations[0]!.nodeId = 'absent'), 'missing-reference'],
  ['workspace', (p) => (p.teams[0]!.workspaceId = 'absent'), 'missing-reference'],
  ['plan', (p) => p.plan.destinationIds.push('absent'), 'missing-reference'],
  ['nonfictional member', (p) => (p.teams[0]!.members[0]!.fictional = false), 'real-person-in-demonstration'],
];
for (const [label, edit, code] of edits)
  test('draft error blocks publication: ' + label, () => {
    const p = structuredClone(raw);
    edit(p);
    const result = core.parseProject(JSON.stringify(p));
    if (!result.ok) throw Error(JSON.stringify(result.issues));
    expect(result.issues).toContainEqual(expect.objectContaining({ severity: 'error', code }));
    expect(core.publishProject(result.document, time).ok).toBe(false);
    if (label === 'dangling edge') expect(core.buildVenueModel(result.document.event).ok).toBe(false);
  });
test('project round trip', () => {
  const p = project();
  const r = core.parseProject(core.serializeDocument(p));
  expect(r.issues.filter((i) => i.severity === 'error')).toEqual([]);
  if (!r.ok) throw Error('Unreadable project');
  expect(r.document).toEqual(p);
});
test('public projection, round trip and rejection of injected roster', () => {
  const p = project();
  const pub = core.publishProject(p, time);
  if (!pub.ok) throw Error('Publication failed');
  const doc = pub.value.document;
  const exported = core.serializeDocument(doc);
  expect(exported).not.toMatch(/amber|blue|Canary|Private|Secret|members|teams/i);
  expect(JSON.parse(exported)).toEqual({
    format: 'waymark.event',
    schemaVersion: 1,
    event: p.event,
    revision: 1,
    publishedAt: time,
  });
  expect(core.parsePublishedEvent(exported)).toMatchObject({ ok: true, document: doc });
  expect(core.parsePublishedEvent(JSON.stringify({ ...doc, teams: p.teams })).ok).toBe(false);
});
test('pass exposes only selected fictional team', () => {
  const p = project();
  const pass = core.createTeamPass(p, asId<TeamId>('amber'))!;
  const raw = core.serializeDocument(pass);
  expect(raw).not.toContain('blue');
  expect(core.parseTeamPass(raw)).toMatchObject({
    ok: true,
    document: { pass: { team: p.teams[0]!, eventId: p.event.id } },
  });
  expect(core.createTeamPass(p, asId<TeamId>('absent'))).toBeNull();
});
for (const suffix of ['#/studio', '?member=Canary%20amber#/studio'])
  test('public checkpoint payload ' + suffix, () => {
    const link = core.checkpointLink('https://example.org/app/' + suffix, project().event.id, cp('cp-s'));
    expect(link).toBe('https://example.org/app/#/go/qa-hall/at/cp-s');
    expect(core.readCheckpointLink(link)).toEqual({ eventId: 'qa-hall', checkpointId: 'cp-s' });
  });
