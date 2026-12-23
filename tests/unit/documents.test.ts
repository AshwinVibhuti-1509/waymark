import { describe, expect, it } from 'vitest';
/* The parser must be fed input that TypeScript would refuse, hence `any` in the edits. */
import { asId, LIMITS, type CheckpointId, type EventId, type TeamId } from '../../src/contracts';
import {
  buildVenueModel,
  checkpointLink,
  createTeamPass,
  parseProject,
  parsePublishedEvent,
  parseTeamPass,
  publishProject,
  readCheckpointLink,
  serializeDocument,
} from '../../src/core';
import { editedProjectText, minimalProject, minimalProjectText } from '../fixtures';

describe('parseProject', () => {
  it('accepts the fixture without issues', () => {
    expect(parseProject(minimalProjectText)).toMatchObject({ ok: true, issues: [] });
  });

  it('survives a round trip unchanged', () => {
    const project = minimalProject();
    expect(parseProject(serializeDocument(project))).toEqual({ ok: true, document: project, issues: [] });
  });

  it.each([
    ['malformed-json', '{ "format": '],
    ['wrong-format', '[]'],
    ['wrong-format', 'null'],
    ['wrong-format', '{ "format": "waymark.event" }'],
    ['unsupported-version', editedProjectText((p) => (p.schemaVersion = 2))],
    ['too-large', ' '.repeat(LIMITS.documentBytes + 1)],
  ])('refuses unreadable text: %s', (code, text) => {
    expect(parseProject(text)).toMatchObject({ ok: false, issues: [{ code }] });
  });

  it.each<[string, (project: any) => void]>([
    ['zero cost', (p) => (p.event.venue.edges[0].cost = 0)],
    ['negative cost', (p) => (p.event.venue.edges[0].cost = -5)],
    ['fractional cost', (p) => (p.event.venue.edges[0].cost = 1.5)],
    ['non-finite coordinate', (p) => (p.event.venue.nodes[0].position.x = Infinity)],
    ['coordinate out of range', (p) => (p.event.venue.nodes[0].position.x = 1e9)],
    ['missing field', (p) => delete p.event.venue.edges[0].stepFree],
    ['unknown field', (p) => (p.event.venue.edges[0].wheelchair = true)],
    ['malformed id', (p) => (p.event.venue.nodes[0].id = '<b>Gate</b>')],
    ['confirmed step-free without a basis', (p) => delete p.event.venue.edges[0].stepFree.basis],
    ['date without an offset', (p) => (p.event.startsAt = '2027-02-12T09:00:00')],
    ['unknown time zone', (p) => (p.event.timeZone = 'Mars/Olympus')],
    ['too many checkpoints', (p) => (p.event.checkpoints = Array(LIMITS.checkpoints + 1).fill(p.event.checkpoints[0]))],
  ])('refuses the wrong shape: %s', (_name, edit) => {
    expect(parseProject(editedProjectText(edit))).toMatchObject({ ok: false, issues: [{ code: 'invalid-shape' }] });
  });

  it.each<[string, string, (project: any) => void]>([
    ['duplicate-id', 'event.venue.nodes.1.id', (p) => (p.event.venue.nodes[1].id = 'gate')],
    ['missing-reference', 'event.venue.edges.0.from', (p) => (p.event.venue.edges[0].from = 'nowhere')],
    ['missing-reference', 'event.venue.nodes.0.floorId', (p) => (p.event.venue.nodes[0].floorId = 'nowhere')],
    ['missing-reference', 'event.destinations.0.nodeId', (p) => (p.event.destinations[0].nodeId = 'nowhere')],
    ['missing-reference', 'event.activities.0.destinationId', (p) => (p.event.activities[0].destinationId = 'nowhere')],
    ['missing-reference', 'plan.checkpointIds.0', (p) => (p.plan.checkpointIds[0] = 'nowhere')],
    ['missing-reference', 'teams.0.workspaceId', (p) => (p.teams[0].workspaceId = 'nowhere')],
    ['duplicate-id', 'teams.1.members.0.id', (p) => (p.teams[1].members[0].id = 'member-one')],
    ['self-connection', 'event.venue.edges.0', (p) => (p.event.venue.edges[0].to = 'gate')],
    ['level-change-kind', 'event.venue.edges.2.kind', (p) => (p.event.venue.edges[2].kind = 'corridor')],
    ['level-change-geometry', 'event.venue.edges.2.bends', (p) => (p.event.venue.edges[2].bends = [{ x: 0, y: 0 }])],
    ['level-change-geometry', 'event.venue.edges.0.exitHeading', (p) => (p.event.venue.edges[0].exitHeading = { atTo: 0 })],
    ['step-free-contradiction', 'event.venue.edges.2.stepFree', (p) => (p.event.venue.edges[2].stepFree = { status: 'confirmed', basis: 'x' })],
    ['invalid-time-range', 'event.activities.0.endsAt', (p) => (p.event.activities[0].endsAt = p.event.activities[0].startsAt)],
    ['real-person-in-demonstration', 'teams.0.members.0.fictional', (p) => (p.teams[0].members[0].fictional = false)],
  ])('opens an inconsistent draft but reports %s at %s', (code, path, edit) => {
    const result = parseProject(editedProjectText(edit));
    expect(result.ok).toBe(true);
    const errors = result.issues.filter((issue) => issue.severity === 'error');
    expect(errors.map((issue) => [issue.code, issue.path.join('.')])).toContainEqual([code, path]);
  });

  it('reports a manual sign change that no longer fits as a warning', () => {
    const text = editedProjectText((p) => {
      p.plan.overrides = [{ kind: 'suppress-face', nodeId: 'desk', approach: { kind: 'edge', edgeId: 'gate-foyer' } }];
    });
    expect(parseProject(text)).toMatchObject({ ok: true, issues: [{ code: 'stale-override', severity: 'warning' }] });
  });
});

describe('publishing', () => {
  const now = '2027-02-01T10:00:00+05:30';

  it('publishes nothing about teams', () => {
    const result = publishProject(minimalProject(), now);
    if (!result.ok) throw new Error('expected success');
    const text = serializeDocument(result.value.document);
    expect(text).not.toMatch(/team|member|Test Person/i);
    expect(parsePublishedEvent(text)).toMatchObject({ ok: true, issues: [] });
  });

  it('refuses a published event that carries teams', () => {
    const result = publishProject(minimalProject(), now);
    if (!result.ok) throw new Error('expected success');
    const text = JSON.stringify({ ...result.value.document, teams: minimalProject().teams });
    expect(parsePublishedEvent(text)).toMatchObject({ ok: false, issues: [{ code: 'invalid-shape' }] });
  });

  it('counts revisions', () => {
    const first = publishProject(minimalProject(), now);
    if (!first.ok) throw new Error('expected success');
    const second = publishProject(first.value.project, now);
    expect(second).toMatchObject({ ok: true, value: { document: { revision: 2 } } });
  });

  it('refuses a project with errors', () => {
    const draft = parseProject(editedProjectText((p) => (p.event.destinations[0].nodeId = 'nowhere')));
    if (!draft.ok) throw new Error('expected a readable draft');
    expect(publishProject(draft.document, now)).toMatchObject({ ok: false, issues: [{ code: 'missing-reference' }] });
  });

  it('puts exactly one team in a team pass', () => {
    const pass = createTeamPass(minimalProject(), asId<TeamId>('team-one'));
    if (!pass) throw new Error('expected a pass');
    const text = serializeDocument(pass);
    expect(text).toContain('Test Person One');
    expect(text).not.toMatch(/team-two|Test Person Two/);
    expect(parseTeamPass(text)).toEqual({ ok: true, document: pass, issues: [] });
    expect(createTeamPass(minimalProject(), asId<TeamId>('team-nine'))).toBeNull();
  });
});

describe('checkpoint links', () => {
  const event = asId<EventId>('smoke-test');
  const checkpoint = asId<CheckpointId>('cp-gate');

  it('round trips, replacing any existing hash', () => {
    const link = checkpointLink('https://example.test/app/#/studio', event, checkpoint);
    expect(link).toBe('https://example.test/app/#/go/smoke-test/at/cp-gate');
    expect(readCheckpointLink(link)).toEqual({ eventId: event, checkpointId: checkpoint });
  });

  it.each(['', '#/go', '#/go/a', '#/go/a/at/', '#/go/a/at/b/c', '#/go/a/at/%3Cb%3E', 'https://example.test/'])(
    'refuses %j',
    (text) => expect(readCheckpointLink(text)).toBeNull(),
  );
});

describe('buildVenueModel', () => {
  it('refuses an event with errors', () => {
    const event = minimalProject().event;
    const broken = { ...event, venue: { ...event.venue, nodes: event.venue.nodes.slice(1) } };
    expect(buildVenueModel(broken)).toMatchObject({ ok: false });
  });
});
