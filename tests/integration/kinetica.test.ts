import { expect, test } from 'vitest';
import {
  asId,
  type ActivityId,
  type EventConfig,
  type RouteProfile,
  type SignFace,
  type SignageSpecification,
} from '../../src/contracts';
import {
  applyVenueChanges,
  assessDisruption,
  checkCoverage,
  compileSignage,
  findRoute,
  parseProject,
  parseTeamPass,
} from '../../src/core';
import { demoProject } from '../../src/demo';
import { cp, dest, edge, model, node, paths, walk } from '../fixtures/independent';
import pass from '../../src/demo/waymark-demo-team-pass-solaris.json';

if (demoProject.status !== 'available') throw Error('Missing KINETICA');
const project = parseProject(demoProject.text);
if (!project.ok || project.issues.some((i) => i.severity === 'error'))
  throw Error(JSON.stringify(project.issues));
const { event, plan } = project.document;
const graph = model(event);
const baseline = compileSignage(graph, plan);
const registration = cp('cp-registration');
const arena = dest('dest-hack-arena');
const loft = dest('dest-quiet-loft');
const alpha = dest('dest-workshop-alpha');
const link = edge('e-link-corridor');
const profiles = ['standard', 'step-free'] as const;

function verifyJourneys(data: EventConfig, spec: SignageSpecification) {
  const venue = model(data);
  const coverage = checkCoverage(venue, spec, plan);
  const expectedFaces = new Set<string>();
  expect(spec.conflicts).toEqual([]);
  expect(spec.unsigned).toHaveLength(6);
  expect(coverage.walks).toHaveLength(120);
  let index = 0;
  for (const checkpointId of plan.checkpointIds)
    for (const destinationId of plan.destinationIds)
      for (const profile of plan.profiles) {
        const start = data.checkpoints.find((c) => c.id === checkpointId)!.nodeId;
        const end = data.destinations.find((d) => d.id === destinationId)!.nodeId;
        const best = paths(data.venue, start, end, profile)[0];
        const result = findRoute(venue, {
          origin: { kind: 'checkpoint', checkpointId },
          destinationId,
          constraints: { profile },
        });
        const w = coverage.walks[index++]!;
        expect(w).toMatchObject({ checkpointId, destinationId, profile });
        const reference = walk(data, spec.faces, checkpointId, destinationId, profile);
        expect(w.steps.map((step) => step.edgeId)).toEqual(reference.trace);
        if (destinationId === loft && profile === 'step-free') {
          expect(best).toBeUndefined();
          const reason = { code: 'no-confirmed-step-free-route', unverifiedEdgeIds: [] };
          expect(result).toMatchObject({ status: 'failed', reason });
          expect(spec.unsigned).toContainEqual({ checkpointId, destinationId, profile, reason });
          expect(w.outcome).toMatchObject({ status: 'failed', failure: { code: reference.code } });
          continue;
        }
        if (!best) throw Error(JSON.stringify({ checkpointId, destinationId, profile }));
        expect(w.outcome.status).toBe('arrived');
        expect(reference.code).toBe('arrived');
        expect(reference.trace).toEqual(best.edgeIds);
        if (start === end) expect(result.status).toBe('already-there');
        else expect(result).toMatchObject({ status: 'found', ...best });
        for (const [i, id] of best.edgeIds.entries()) {
          const at = best.nodeIds[i]!;
          const previous = best.edgeIds[i - 1];
          const choices = data.venue.edges.filter(
            (e) =>
              e.availability.status === 'open' &&
              e.id !== previous &&
              (e.from === at || (e.to === at && e.direction === 'both')),
          );
          const level = (s: string) =>
            data.venue.floors.find((f) => f.id === data.venue.nodes.find((n) => n.id === s)!.floorId)!.level;
          if (i && choices.length === 1 && level(at) === level(best.nodeIds[i + 1]!)) continue;
          const key = at + (previous ? ':edge:' + previous : ':checkpoint:' + checkpointId);
          expectedFaces.add(key);
          const face = spec.faces.find((f) => f.id === key);
          expect(
            face?.directions
              .find((d) => d.outgoingEdgeId === id)
              ?.items.some((item) => item.destinationId === destinationId && item.profiles.includes(profile)),
            key,
          ).toBe(true);
        }
      }
  expect(spec.faces.map((f) => f.id)).toEqual([...expectedFaces].sort());
  expect(coverage).toMatchObject({ arrivedCount: 114, failedCount: 6 });
  console.info('KINETICA', index, 'journeys', expectedFaces.size, 'faces');
}

function checkArena(data: EventConfig, profile: RouteProfile, closed: boolean) {
  const r = findRoute(model(data), {
    origin: { kind: 'checkpoint', checkpointId: registration },
    destinationId: arena,
    constraints: { profile },
  });
  if (r.status !== 'found' || r.distance.status !== 'measured') throw Error(JSON.stringify(r));
  expect(r.totalCost).toBe(closed ? 94 : 83);
  expect(r.distance.value).toBeCloseTo(closed ? 95 : 83.2);
  expect(r.duration).toEqual({ status: 'measured', value: closed ? 76 : 66 });
  if (closed) {
    expect(r.edgeIds).not.toContain(link);
    expect(r.edgeIds).toContain('e-plaza-east');
  } else {
    expect(r.steps[0]).toMatchObject({ turn: 'straight', heading: 90 });
    expect(r.edgeIds).toContain(link);
  }
}
test('KINETICA A registration to Hack Arena', () => {
  for (const p of profiles) checkArena(event, p, false);
});
test('KINETICA B complete face inventory and exactly six expected exclusions', () => {
  expect(event.venue.edges).toHaveLength(56);
  expect(plan.overrides).toEqual([]);
  verifyJourneys(event, baseline);
});
test('KINETICA C missing North-East face and restoration', () => {
  const sign = 'n-north-east-jct:edge:e-atrium-ne-jct';
  const damaged = compileSignage(graph, {
    ...plan,
    overrides: [
      {
        kind: 'suppress-face',
        nodeId: node('n-north-east-jct'),
        approach: { kind: 'edge', edgeId: edge('e-atrium-ne-jct') },
      },
    ],
  });
  expect(damaged.faces.map((f) => f.id)).toEqual(baseline.faces.map((f) => f.id).filter((id) => id !== sign));
  const result = checkCoverage(graph, damaged, plan);
  const failures = result.walks.filter((w) => w.destinationId !== loft && w.outcome.status === 'failed');
  // The confirmed corridors via the stairs landing cost 14+8 versus 18+10 via the missing face.
  const best = paths(event.venue, 'n-reg-desk', 'n-workshop-alpha', 'step-free')[0]!;
  expect(best.edgeIds.slice(1, 3)).toEqual(['e-atrium-n-stairs', 'e-n-stairs-ramp-0']);
  const workshop = result.walks.find(
    (w) => w.checkpointId === registration && w.destinationId === alpha && w.profile === 'step-free',
  )!;
  expect(workshop.outcome.status).toBe('arrived');
  expect(workshop.steps.map((s) => s.edgeId)).toEqual(best.edgeIds);
  for (const w of result.walks) {
    const expected = walk(event, damaged.faces, w.checkpointId, w.destinationId, w.profile);
    expect(w.steps.map((s) => s.edgeId)).toEqual(expected.trace);
    expect(w.outcome.status === 'arrived' ? 'arrived' : w.outcome.failure.code).toBe(expected.code);
  }
  for (const profile of profiles)
    expect(
      failures.find(
        (w) => w.checkpointId === registration && w.destinationId === arena && w.profile === profile,
      )?.outcome,
    ).toMatchObject({
      failure: {
        code: 'missing-direction',
        nodeId: 'n-north-east-jct',
        signFaceId: null,
        optionEdgeIds: ['e-link-corridor', 'e-ne-jct-n-ramp'],
      },
    });
  for (const w of failures)
    expect(w.outcome).toMatchObject({ failure: { nodeId: 'n-north-east-jct', code: 'missing-direction' } });
  console.info('suppression', result.failedCount, 'total failed');
  const restored = compileSignage(graph, plan);
  expect(restored).toEqual(baseline);
  expect(checkCoverage(graph, restored, plan).failedCount).toBe(6);
});

function print(f: SignFace) {
  return f.directions
    .map((d) =>
      JSON.stringify([d.turn ?? d.heading, d.transition, d.items.map((i) => [i.label, i.profiles])]),
    )
    .sort();
}
function compare(data: EventConfig) {
  const report = assessDisruption({ model: graph, plan }, { model: model(data), plan });
  expect(report.before).toEqual(baseline);
  const ids = new Set([...baseline.faces, ...report.after.faces].map((f) => f.id));
  const expected = [...ids].sort().map((id) => {
    const a = baseline.faces.find((f) => f.id === id);
    const b = report.after.faces.find((f) => f.id === id);
    return [
      id,
      !a
        ? 'required'
        : !b
          ? 'obsolete'
          : JSON.stringify(print(a)) === JSON.stringify(print(b))
            ? 'unchanged'
            : 'modified',
    ];
  });
  expect(report.signage.faces.map((f) => [f.faceId, f.status])).toEqual(expected);
  console.info(
    'revisions',
    Object.fromEntries(
      ['unchanged', 'modified', 'required', 'obsolete'].map((s) => [
        s,
        expected.filter((row) => row[1] === s).length,
      ]),
    ),
    report.journeys.length,
    'changed journeys',
  );
  return report;
}
test('KINETICA D closure, alternate path and full physical delta', () => {
  const change = applyVenueChanges(event, [{ kind: 'close-edge', edgeId: link }]);
  if (!change.ok) throw Error(JSON.stringify(change.issues));
  const report = compare(change.value);
  expect(report.unreachableDestinationIds).toEqual([]);
  verifyJourneys(change.value, report.after);
  for (const p of profiles) checkArena(change.value, p, true);
  expect(report.signage.faces.find((f) => f.faceId === 'n-reg-desk:checkpoint:cp-registration')?.status).toBe(
    'modified',
  );
  expect(event.venue.edges.find((e) => e.id === link)?.availability.status).toBe('open');
});
test('KINETICA E move activity and disable only Workshop Alpha', () => {
  const auditorium = dest('dest-auditorium');
  const activityId = asId<ActivityId>('act-ws-edge-ai');
  const change = applyVenueChanges(event, [
    { kind: 'move-activity', activityId, destinationId: auditorium },
    { kind: 'disable-destination', destinationId: alpha },
  ]);
  if (!change.ok) throw Error(JSON.stringify(change.issues));
  expect(change.value.activities.find((a) => a.id === activityId)?.destinationId).toBe(auditorium);
  const { after } = compare(change.value);
  const items = after.faces.flatMap((f) => f.directions.flatMap((d) => d.items.map((i) => i.destinationId)));
  expect(items).not.toContain(alpha);
  expect(items).toContain('dest-workshop-beta');
  expect(
    after.unsigned.filter((u) => u.destinationId === alpha && u.reason.code === 'destination-disabled'),
  ).toHaveLength(12);
  expect(
    findRoute(model(change.value), {
      origin: { kind: 'checkpoint', checkpointId: registration },
      destinationId: auditorium,
      constraints: { profile: 'step-free' },
    }).status,
  ).toBe('found');
});
test('KINETICA F Solaris workspace, stairs versus lift and voluntary meeting', () => {
  const r = parseTeamPass(JSON.stringify(pass));
  if (!r.ok) throw Error('Bad team pass');
  const { team } = r.document.pass;
  expect(team.meetingPoint).toMatchObject({
    destinationId: 'dest-cafeteria',
    setAt: '2027-02-12T12:15:00+05:30',
  });
  expect(team.workspaceId).toBe('dest-pod-alpha');
  for (const [start, target, profile, metres, seconds, via] of [
    ['n-reg-desk', team.workspaceId!, 'standard', 109.8, 95, 'e-north-stairs-01'],
    ['n-reg-desk', team.workspaceId!, 'step-free', 117.4, 118, 'e-east-lift-01'],
    ['n-pod-a', team.meetingPoint!.destinationId, 'step-free', 134.4, 132, 'e-east-lift-01'],
  ] as const) {
    const result = findRoute(graph, {
      origin: { kind: 'node', nodeId: node(start) },
      destinationId: target,
      constraints: { profile },
    });
    if (result.status !== 'found' || result.distance.status !== 'measured')
      throw Error(JSON.stringify(result));
    const end = event.destinations.find((d) => d.id === target)!.nodeId;
    expect(result).toMatchObject(paths(event.venue, start, end, profile)[0]!);
    expect(result.edgeIds).toContain(via);
    expect(result.distance.value).toBeCloseTo(metres);
    expect(result.duration).toEqual({ status: 'measured', value: seconds });
  }
});
