import { describe, expect, it, vi } from 'vitest';
import type { EventConfig, NavigationFailure, SignageSpecification, SignOverride, SignagePlan } from '../../contracts';
import {
  applyVenueChanges,
  assessDisruption,
  checkCoverage,
  compareSignage,
  compileSignage,
  explainNavigationFailure,
  findRoute,
  type VenueModel,
} from '../index';
import { randomEvent } from './random-venue';
import { followSigns } from './reference';
import { closed, confirmed, CROSS_EDGES, CROSS_NODES, edge, model, node, oneWay, plan, query, sketch, sketchEvent, starting, steps, to, via } from './sketch';

// Thousands of cases: seconds on a slow or busy computer, where the default limit is 5.
vi.setConfig({ testTimeout: 60_000 });

const cross = sketch(CROSS_NODES, CROSS_EDGES);

const face = (signage: SignageSpecification, id: string) => signage.faces.find((candidate) => candidate.id === id);

/** Compiles, then walks the same journeys. */
function lost(venue: VenueModel, signagePlan: SignagePlan): readonly (NavigationFailure | null)[] {
  return checkCoverage(venue, compileSignage(venue, signagePlan), signagePlan).walks.map(({ outcome }) =>
    outcome.status === 'failed' ? outcome.failure : null,
  );
}

describe('compileSignage', () => {
  it('gives visitors from different sides different faces and turns', () => {
    const signage = compileSignage(cross, plan(['s', 'n'], ['e']));
    expect(face(signage, 'c:edge:cs')).toMatchObject({ facing: 0, directions: [{ turn: 'right', heading: 90 }] });
    expect(face(signage, 'c:edge:cn')).toMatchObject({ facing: 180, directions: [{ turn: 'left', heading: 90 }] });
  });

  it('puts destinations that share a way under one arrow, sorted by name', () => {
    const venue = sketch({ ...CROSS_NODES, f: [20, 0] }, [...CROSS_EDGES, ['ef', 'e', 'f']]);
    const signage = compileSignage(venue, plan(['s'], ['f', 'e', 'w']));
    expect(face(signage, 'c:edge:cs')!.directions).toMatchObject([
      { outgoingEdgeId: 'ce', items: [{ label: 'E' }, { label: 'F' }] },
      { outgoingEdgeId: 'cw', items: [{ label: 'W' }] },
    ]);
    // At E the only way on leads to F, so no sign is needed there.
    expect(face(signage, 'e:edge:ce')).toBeUndefined();
  });

  it('marks checkpoint faces and signs every start', () => {
    expect(compileSignage(cross, plan(['s'], ['e'])).faces).toMatchObject([
      { id: 'c:edge:cs', checkpointId: null },
      { id: 's:checkpoint:at-s', checkpointId: 'at-s' },
    ]);
  });

  it('signs a change of level even where it is the only way on', () => {
    const venue = sketch({ a: [0, 0], b: [10, 0], up: [10, 0, 1] }, [['ab', 'a', 'b'], ['st', 'b', 'up', { ...steps, kind: 'stairs' }]]);
    expect(face(compileSignage(venue, plan(['a'], ['up'])), 'b:edge:ab')).toMatchObject({
      directions: [{ outgoingEdgeId: 'st', turn: null, transition: { by: 'stairs', change: 'up' } }],
    });
  });

  it('separates profiles whose ways differ and merges those that agree', () => {
    const venue = sketch({ a: [0, 0], b: [10, 0], c: [20, 0] }, [
      ['ab', 'a', 'b', confirmed],
      ['fast', 'b', 'c', steps],
      ['slow', 'b', 'c', { ...confirmed, cost: 5 }],
    ]);
    const signage = compileSignage(venue, plan(['a'], ['c'], [], ['step-free', 'standard']));
    expect(face(signage, 'a:checkpoint:at-a')!.directions).toMatchObject([{ items: [{ profiles: ['standard', 'step-free'] }] }]);
    expect(face(signage, 'b:edge:ab')!.directions).toMatchObject([
      { outgoingEdgeId: 'fast', items: [{ profiles: ['standard'] }] },
      { outgoingEdgeId: 'slow', items: [{ profiles: ['step-free'] }] },
    ]);
    expect(signage.conflicts).toEqual([]);
  });

  it('lists journeys it cannot sign', () => {
    const venue = sketch({ a: [0, 0], b: [10, 0] }, [['ab', 'a', 'b', closed]]);
    expect(compileSignage(venue, plan(['a'], ['b', 'a']))).toMatchObject({
      faces: [],
      unsigned: [{ checkpointId: 'at-a', destinationId: 'to-b', reason: { code: 'unreachable', closedEdgeIds: ['ab'] } }],
    });
  });
});

describe('checkCoverage finds the exact point of failure', () => {
  const add = (outgoing: string, destination = 'e'): SignOverride => ({
    kind: 'add-direction',
    nodeId: node('c'),
    approach: via('cs'),
    destinationId: to(destination),
    profile: 'standard',
    outgoingEdgeId: edge(outgoing),
  });
  const suppress: SignOverride = { kind: 'suppress-face', nodeId: node('c'), approach: via('cs') };

  it('nothing wrong', () => {
    const signagePlan = plan(['s'], ['e']);
    const result = checkCoverage(cross, compileSignage(cross, signagePlan), signagePlan);
    expect(result).toMatchObject({ arrivedCount: 1, failedCount: 0 });
    expect(result.walks[0]!.steps).toMatchObject([
      { nodeId: 's', edgeId: 'cs', basis: 'sign', signFaceId: 's:checkpoint:at-s' },
      { nodeId: 'c', edgeId: 'ce', basis: 'sign', signFaceId: 'c:edge:cs' },
    ]);
  });

  it('missing sign', () => {
    const [failure] = lost(cross, plan(['s'], ['e'], [suppress]));
    expect(failure).toEqual({
      code: 'missing-direction',
      nodeId: 'c',
      approach: via('cs'),
      signFaceId: null,
      optionEdgeIds: ['ce', 'cn', 'cw'],
    });
    expect(explainNavigationFailure(cross, failure!)).toBe('At C there are 3 ways on and no sign.');
  });

  it('sign that omits one destination', () => {
    const omit: SignOverride = { kind: 'suppress-direction', nodeId: node('c'), approach: via('cs'), destinationId: to('e'), profile: 'standard' };
    expect(lost(cross, plan(['s'], ['e', 'w'], [omit]))).toEqual([
      expect.objectContaining({ code: 'missing-direction', nodeId: 'c', signFaceId: 'c:edge:cs' }),
      null,
    ]);
  });

  it('conflicting sign', () => {
    const signagePlan = plan(['s'], ['e'], [add('cw')]);
    expect(compileSignage(cross, signagePlan).conflicts).toEqual([
      { faceId: 'c:edge:cs', destinationId: 'to-e', profile: 'standard', outgoingEdgeIds: ['ce', 'cw'] },
    ]);
    expect(lost(cross, signagePlan)).toMatchObject([{ code: 'conflicting-directions', nodeId: 'c', outgoingEdgeIds: ['ce', 'cw'] }]);
  });

  it('sign into a dead end', () => {
    expect(lost(cross, plan(['s'], ['e'], [suppress, add('cw')]))).toMatchObject([{ code: 'dead-end', nodeId: 'w' }]);
  });

  it('sign to a closed connection', () => {
    const venue = sketch(CROSS_NODES, [...CROSS_EDGES, ['cx', 'c', 'n', closed]]);
    expect(lost(venue, plan(['s'], ['e'], [suppress, add('cx')]))).toMatchObject([{ code: 'blocked', edgeId: 'cx', cause: 'closed' }]);
  });

  it('sign against a one-way connection', () => {
    const venue = sketch(CROSS_NODES, [...CROSS_EDGES, ['nc', 'n', 'c', oneWay]]);
    expect(lost(venue, plan(['s'], ['e'], [suppress, add('nc')]))).toMatchObject([{ code: 'blocked', edgeId: 'nc', cause: 'wrong-way' }]);
  });

  it('step-free visitor sent to steps', () => {
    const venue = sketch({ a: [0, 0], b: [10, 0], c: [20, 0] }, [['ab', 'a', 'b', confirmed], ['bc', 'b', 'c', steps]]);
    expect(lost(venue, plan(['a'], ['c'], [], ['step-free']))).toMatchObject([
      // Nothing was compiled, and there is only one way to try.
      { code: 'blocked', nodeId: 'b', edgeId: 'bc', cause: 'not-confirmed-step-free' },
    ]);
  });

  it('circle', () => {
    // A ring a-b-c with an exit d at c. The sign at c sends the visitor round again.
    const venue = sketch({ a: [0, 0], b: [10, 0], c: [5, 10], d: [5, 20], s: [-10, 0] }, [
      ['ab', 'a', 'b', oneWay],
      ['bc', 'b', 'c', oneWay],
      ['ca', 'c', 'a', oneWay],
      ['cd', 'c', 'd'],
      ['sa', 's', 'a'],
    ]);
    const wrong: SignOverride[] = [
      { kind: 'suppress-face', nodeId: node('c'), approach: via('bc') },
      { kind: 'add-direction', nodeId: node('c'), approach: via('bc'), destinationId: to('d'), profile: 'standard', outgoingEdgeId: edge('ca') },
      { kind: 'add-direction', nodeId: node('a'), approach: via('ca'), destinationId: to('d'), profile: 'standard', outgoingEdgeId: edge('ab') },
    ];
    const [failure] = lost(venue, plan(['s'], ['d'], wrong));
    expect(failure).toEqual({ code: 'loop', cycleNodeIds: ['b', 'c', 'a'] });
    expect(explainNavigationFailure(venue, failure!)).toBe('The directions lead in a circle: B, C, A, B.');
  });

  it('unknown and disabled places', () => {
    const event = sketchEvent({ a: [0, 0], b: [10, 0] }, [['ab', 'a', 'b']]);
    const venue = model({ ...event, destinations: event.destinations.map((d) => ({ ...d, enabled: d.id !== to('b') })) });
    expect(lost(venue, plan(['a', 'ghost'], ['b', 'ghost']))).toEqual([
      { code: 'destination-disabled' },
      { code: 'unknown-destination' },
      { code: 'unknown-checkpoint' },
      { code: 'unknown-checkpoint' },
    ]);
  });
});

describe('overrides', () => {
  it('that no longer fit are ignored', () => {
    const stale: SignOverride[] = [
      { kind: 'suppress-face', nodeId: node('c'), approach: via('gone') },
      { kind: 'suppress-face', nodeId: node('c'), approach: starting('s') },
      { kind: 'add-direction', nodeId: node('c'), approach: via('cs'), destinationId: to('e'), profile: 'standard', outgoingEdgeId: edge('gone') },
    ];
    expect(compileSignage(cross, plan(['s'], ['e'], stale))).toEqual(compileSignage(cross, plan(['s'], ['e'])));
  });

  it('suppress before they add, whatever their order', () => {
    const redirect: SignOverride[] = [
      { kind: 'add-direction', nodeId: node('c'), approach: via('cs'), destinationId: to('e'), profile: 'standard', outgoingEdgeId: edge('cn') },
      { kind: 'suppress-face', nodeId: node('c'), approach: via('cs') },
    ];
    expect(face(compileSignage(cross, plan(['s'], ['e'], redirect)), 'c:edge:cs')!.directions).toMatchObject([
      { outgoingEdgeId: 'cn', items: [{ source: 'override' }] },
    ]);
  });
});

/** A square a-b-d-c-a with a stub s below a: two ways from s to d. */
const squareEvent = sketchEvent({ s: [0, 20], a: [0, 10], b: [0, 0], c: [10, 10], d: [10, 0] }, [
  ['sa', 's', 'a'],
  ['ab', 'a', 'b'],
  ['bd', 'b', 'd'],
  ['ac', 'a', 'c', { cost: 2 }],
  ['cd', 'c', 'd', { cost: 2 }],
]);

function changed(event: EventConfig, ...changes: Parameters<typeof applyVenueChanges>[1]): EventConfig {
  const result = applyVenueChanges(event, changes);
  if (!result.ok) throw new Error(JSON.stringify(result.issues));
  return result.value;
}

describe('disruption', () => {
  const signagePlan = plan(['s'], ['d', 'a']);
  const assess = (after: EventConfig, afterPlan = signagePlan) =>
    assessDisruption({ model: model(squareEvent), plan: signagePlan }, { model: model(after), plan: afterPlan });
  const statuses = (report: ReturnType<typeof assess>) => report.signage.faces.map((f) => `${f.faceId} ${f.status}`);

  it('closing a corridor changes only the signs it affects', () => {
    const report = assess(changed(squareEvent, { kind: 'close-edge', edgeId: edge('ab') }));
    // With a-b closed, a has one way on, so its sign is no longer needed.
    expect(statuses(report)).toEqual(['a:edge:sa obsolete', 's:checkpoint:at-s unchanged']);
    expect(report.journeys).toMatchObject([
      { destinationId: 'to-d', effect: 'rerouted', before: { edgeIds: ['sa', 'ab', 'bd'] }, after: { edgeIds: ['sa', 'ac', 'cd'] } },
    ]);
    expect(report.affectedDestinationIds).toEqual(['to-d']);
    expect(report.unreachableDestinationIds).toEqual([]);
  });

  it('a more expensive corridor turns the arrow', () => {
    const report = assess(changed(squareEvent, { kind: 'set-edge-cost', edgeId: edge('ab'), cost: 9 }));
    expect(report.signage.faces[0]).toMatchObject({
      status: 'modified',
      destinationIds: ['to-d'],
      before: { directions: [{ turn: 'straight' }] },
      after: { directions: [{ turn: 'right' }] },
    });
  });

  it('reports destinations nobody can reach any more', () => {
    const report = assess(changed(squareEvent, { kind: 'close-edge', edgeId: edge('sa') }));
    expect(report.unreachableDestinationIds).toEqual(['to-a', 'to-d']);
    expect(report.journeys.map((journey) => journey.effect)).toEqual(['became-unreachable', 'became-unreachable']);
    expect(statuses(report)).toEqual(['a:edge:sa obsolete', 's:checkpoint:at-s obsolete']);
  });

  it('no change means no difference', () => {
    const report = assess(squareEvent);
    expect(report.signage.faces.every((f) => f.status === 'unchanged')).toBe(true);
    expect([report.journeys, report.affectedDestinationIds]).toEqual([[], []]);
  });

  it('a renamed destination needs a new print, a replaced edge with the same arrow does not', () => {
    const renamed = { ...squareEvent, destinations: squareEvent.destinations.map((d) => (d.id === to('d') ? { ...d, name: 'Dome' } : d)) };
    expect(statuses(assess(renamed))).toEqual(['a:edge:sa modified', 's:checkpoint:at-s modified']);

    const original = squareEvent.venue.edges.find((e) => e.id === edge('ab'))!;
    const replaced = changed(squareEvent, { kind: 'remove-edge', edgeId: edge('ab') }, { kind: 'add-edge', edge: { ...original, id: edge('new-ab') } });
    expect(statuses(assess(replaced))).toEqual(['a:edge:sa unchanged', 's:checkpoint:at-s unchanged']);
  });
});

describe('applyVenueChanges', () => {
  it('leaves the original alone', () => {
    const before = structuredClone(squareEvent);
    changed(squareEvent, { kind: 'close-edge', edgeId: edge('ab'), reason: 'Wet floor' });
    expect(squareEvent).toEqual(before);
  });

  it('moves destinations and activities', () => {
    const event: EventConfig = {
      ...squareEvent,
      activities: [{ id: 'talk' as never, title: 'Talk', destinationId: to('a'), startsAt: '2027-01-01T10:00:00Z', endsAt: '2027-01-01T11:00:00Z', status: 'scheduled' }],
    };
    const after = changed(event, { kind: 'move-activity', activityId: 'talk' as never, destinationId: to('d') }, { kind: 'move-destination', destinationId: to('d'), nodeId: node('c') });
    expect(after.activities[0]!.destinationId).toBe('to-d');
    expect(findRoute(model(after), query('s', 'd'))).toMatchObject({ nodeIds: ['s', 'a', 'c'] });
  });

  it.each([
    [{ kind: 'close-edge', edgeId: edge('gone') }, 'missing-reference'],
    [{ kind: 'move-destination', destinationId: to('a'), nodeId: node('gone') }, 'missing-reference'],
    [{ kind: 'set-edge-cost', edgeId: edge('ab'), cost: 0 }, 'invalid-shape'],
    [{ kind: 'add-edge', edge: squareEvent.venue.edges[0]! }, 'duplicate-id'],
  ] as const)('refuses %j', (change, code) => {
    expect(applyVenueChanges(squareEvent, [change])).toMatchObject({ ok: false, issues: [{ code }] });
  });
});

describe('on random venues', () => {
  const seeds = Array.from({ length: 60 }, (_, i) => i + 1);
  const names = ['n0', 'n1', 'n2', 'n3', 'n4', 'n5'];
  const full = plan(names.slice(0, 3), names, [], ['standard', 'step-free']);

  it('every journey with a route is signed all the way, judged by an independent walker', () => {
    let journeys = 0;
    for (const seed of seeds) {
      const event = randomEvent(seed, 14, 28);
      const venue = model(event);
      const signage = compileSignage(venue, full);
      expect(signage.conflicts).toEqual([]);
      for (const { checkpointId, destinationId, profile, outcome, steps: walked } of checkCoverage(venue, signage, full).walks) {
        const route = findRoute(venue, { origin: { kind: 'checkpoint', checkpointId }, destinationId, constraints: { profile } });
        if (route.status === 'failed') continue;
        journeys += 1;
        const expected = route.status === 'found' ? route.edgeIds : [];
        expect(outcome, `seed ${seed}`).toEqual({ status: 'arrived' });
        expect(walked.map((step) => step.edgeId)).toEqual(expected);
        expect(followSigns(event, signage, checkpointId, destinationId, profile)).toEqual(expected);
      }
    }
    expect(journeys).toBeGreaterThan(1_000);
  });

  it('every direction is necessary: removing any one loses its visitor or changes nothing they do', () => {
    // A direction may be redundant only at a start or a change of level with one way on.
    for (const seed of seeds.slice(0, 20)) {
      const event = randomEvent(seed, 10, 20);
      const venue = model(event);
      const signagePlan = plan(['n0'], names.slice(1));
      for (const sign of compileSignage(venue, signagePlan).faces) {
        for (const item of sign.directions.flatMap((direction) => direction.items)) {
          const without = plan(['n0'], names.slice(1), [
            { kind: 'suppress-direction', nodeId: sign.nodeId, approach: sign.approach, destinationId: item.destinationId, profile: 'standard' },
          ]);
          const walk = checkCoverage(venue, compileSignage(venue, without), without).walks.find((w) => w.destinationId === item.destinationId)!;
          if (walk.outcome.status === 'failed') {
            expect(walk.outcome.failure).toMatchObject({ code: 'missing-direction', nodeId: sign.nodeId });
          } else {
            expect(walk.steps.find((step) => step.nodeId === sign.nodeId)).toMatchObject({ basis: 'only-way' });
          }
        }
      }
    }
  });

  it('closing any edge and reopening it restores the same signs, and each face is reported once', () => {
    for (const seed of seeds.slice(0, 15)) {
      const event = randomEvent(seed, 12, 22);
      const original = { model: model(event), plan: full };
      for (const { id, availability } of event.venue.edges) {
        if (availability.status === 'closed') continue;
        const shut = changed(event, { kind: 'close-edge', edgeId: id });
        const report = assessDisruption(original, { model: model(shut), plan: full });
        const ids = report.signage.faces.map((f) => f.faceId);
        expect(ids).toEqual([...new Set([...report.before.faces, ...report.after.faces].map((f) => f.id))].sort());
        for (const journey of report.journeys) {
          expect(journey.effect).not.toBe('became-reachable');
          if (journey.after.status === 'found') expect(journey.after.edgeIds).not.toContain(id);
        }
        const reopened = compileSignage(model(changed(shut, { kind: 'reopen-edge', edgeId: id })), full);
        expect(compareSignage(report.before, reopened).faces.every((f) => f.status === 'unchanged')).toBe(true);
      }
    }
  });
});
