import { readFileSync } from 'node:fs';
import { test, expect } from 'vitest';
import { parseProject, parsePublishedEvent, parseTeamPass, checkpointLink } from '../../src/core';
const read = (name: string) =>
  readFileSync(new URL('../../src/demo/waymark-demo-' + name + '.json', import.meta.url), 'utf8');

test('Kinetica demonstration public file and checkpoint payloads exclude all team data', () => {
  const p = parseProject(read('project'));
  const publicText = read('event');
  const doc = parsePublishedEvent(publicText);
  if (!doc.ok || !p.ok) throw Error(JSON.stringify([p.issues, doc.issues]));
  expect(p.issues.filter((i) => i.severity === 'error')).toEqual([]);
  expect(doc.issues.filter((i) => i.severity === 'error')).toEqual([]);
  const { teams, event } = p.document;
  expect(event.origin.kind).toBe('demonstration');
  expect(teams.length).toBeGreaterThan(1);
  expect(doc.document.event).toEqual(event);
  const links = event.checkpoints.map((c) => checkpointLink('https://example.org/', event.id, c.id));
  for (const team of teams) {
    expect(team.members.every((m) => m.fictional)).toBe(true);
    for (const token of [team.id, team.name, ...team.members.flatMap((m) => [m.id, m.displayName])]) {
      expect(publicText).not.toContain(token);
      for (const link of links) expect(decodeURIComponent(link)).not.toContain(token);
    }
  }
});
for (const [file, id] of [
  ['kestrel', 'team-kestrel-labs'],
  ['solaris', 'team-solaris-grid'],
] as const)
  test('Kinetica single team file ' + file, () => {
    const p = parseProject(read('project'));
    const pass = parseTeamPass(read('team-pass-' + file));
    if (!p.ok || !pass.ok) throw Error(JSON.stringify([p.issues, pass.issues]));
    expect(pass.document.pass).toEqual({
      eventId: p.document.event.id,
      team: p.document.teams.find((t) => t.id === id),
    });
  });
