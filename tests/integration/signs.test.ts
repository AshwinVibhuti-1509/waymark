import { expect, test } from 'vitest';
import {
  asId,
  type SignFace,
  type SignFaceId,
  type RouteProfile,
  type SignageSpecification,
  type SignOverride,
  type NavigationEdge,
} from '../../src/contracts';
import * as api from '../../src/core';
import { project, model, cp, edge, node, dest, walk } from '../fixtures/independent';

const { event, plan } = project();
const approach = { kind: 'edge' as const, edgeId: edge('in') };
const common = { nodeId: node('j'), approach, destinationId: dest('to-e'), profile: 'standard' as const };
function face(at: string, via: string, ...arrows: string[]): SignFace {
  return {
    id: asId<SignFaceId>(at + ':edge:' + via),
    nodeId: node(at),
    approach: { kind: 'edge', edgeId: edge(via) },
    facing: null,
    checkpointId: null,
    directions: arrows.map((id) => ({
      outgoingEdgeId: edge(id),
      heading: null,
      transition: null,
      turn: null,
      items: [
        {
          destinationId: dest('to-e'),
          label: 'Room e',
          profiles: ['standard', 'step-free'],
          source: 'override',
        },
      ],
    })),
  };
}
const matrix: [string, SignFace[], string, string[], string, RouteProfile?, string[]?][] = [
  ['direct', [face('j', 'in', 'east')], 'arrived', ['in', 'east'], 'e'],
  ['missing', [], 'missing-direction', ['in'], 'j'],
  ['wrong approach', [face('j', 'north', 'east')], 'missing-direction', ['in'], 'j'],
  ['conflict', [face('j', 'in', 'north', 'east')], 'conflicting-directions', ['in'], 'j'],
  ['reverse', [face('j', 'in', 'west')], 'wrong-way', ['in'], 'j'],
  ['closed', [face('j', 'in', 'east')], 'closed', ['in'], 'j', 'standard', ['east']],
  ['steps', [face('j', 'in', 'stairs')], 'not-confirmed-step-free', ['in'], 'j', 'step-free'],
  ['single stair', [], 'not-confirmed-step-free', ['in'], 'j', 'step-free', ['east', 'north']],
  ['no exits', [], 'dead-end', ['in'], 'j', 'standard', ['north', 'east', 'stairs']],
  ['loop', [face('j', 'in', 'in'), face('s', 'in', 'in')], 'loop', ['in', 'in', 'in'], 'j'],
];
for (const [name, faces, code, trace, at, profile = 'standard', closed = []] of matrix) {
  const edges = event.venue.edges.map(
    (e): NavigationEdge => (closed.includes(e.id) ? { ...e, availability: { status: 'closed' } } : e),
  );
  const scenario = { ...event, venue: { ...event.venue, edges } };
  test('oracle ' + name, () =>
    expect(walk(scenario, faces, 'cp-s', 'to-e', profile)).toEqual({ code, node: at, trace }),
  );
  test('production walk ' + name, () => {
    const spec: SignageSpecification = {
      eventId: event.id,
      compilerVersion: '1',
      faces,
      conflicts: [],
      unsigned: [],
    };
    const result = api.checkCoverage(model(scenario), spec, {
      checkpointIds: [cp('cp-s')],
      destinationIds: [dest('to-e')],
      profiles: [profile],
    });
    const w = result.walks[0]!;
    expect(w.steps.map((s) => s.edgeId)).toEqual(trace);
    if (code === 'arrived') expect(w.outcome.status).toBe('arrived');
    else {
      const blocked = ['wrong-way', 'closed', 'not-confirmed-step-free'].includes(code);
      expect(w.outcome).toMatchObject({
        status: 'failed',
        failure: blocked
          ? { code: 'blocked', cause: code, nodeId: at }
          : code === 'loop'
            ? { code }
            : { code, nodeId: at },
      });
    }
  });
}
test('stable identifier distinguishes approaches', () => {
  expect(api.signFaceId(node('j'), approach)).toBe('j:edge:in');
  expect(api.signFaceId(node('j'), { kind: 'checkpoint', checkpointId: cp('in') })).toBe('j:checkpoint:in');
});
const compile = (overrides: SignOverride[] = []) => api.compileSignage(model(event), { ...plan, overrides });
test('production grouped directions and approach-specific turns', () => {
  const spec = compile();
  for (const [via, facing, turn] of [
    ['in', 0, 'right'],
    ['north', 180, 'left'],
  ] as const) {
    const f = spec.faces.find((f) => f.id === 'j:edge:' + via)!;
    expect(f.facing).toBe(facing);
    expect(f.directions.filter((d) => d.outgoingEdgeId === 'east')).toMatchObject([
      {
        turn,
        heading: 90,
        items: [
          { destinationId: 'to-e', profiles: ['standard', 'step-free'] },
          { destinationId: 'to-u', profiles: ['step-free'] },
        ],
      },
    ]);
    expect(f.directions.find((d) => d.outgoingEdgeId === 'stairs')).toMatchObject({
      turn: null,
      transition: { change: 'up', by: 'stairs' },
    });
  }
  expect(spec.faces.find((f) => f.id === 'e:edge:east')?.directions[0]?.transition?.by).toBe('lift');
  const coverage = api.checkCoverage(model(event), spec, plan);
  expect(coverage).toMatchObject({ arrivedCount: 8, failedCount: 0 });
  expect(coverage.walks).toHaveLength(8);
  for (const w of coverage.walks) {
    const expected = walk(event, spec.faces, w.checkpointId, w.destinationId, w.profile);
    expect(expected.code).toBe('arrived');
    expect(w.steps.map((s) => s.edgeId)).toEqual(expected.trace);
  }
  expect(compile()).toEqual(spec);
});
test('production overrides suppress before adding and report conflict', () => {
  const remove: SignOverride = { ...common, kind: 'suppress-direction' };
  const add: SignOverride = { ...common, kind: 'add-direction', outgoingEdgeId: edge('west') };
  const outcome = (spec: SignageSpecification) =>
    api.checkCoverage(model(event), spec, plan).walks[0]!.outcome;
  expect(outcome(compile([remove]))).toMatchObject({
    failure: { code: 'missing-direction', nodeId: 'j', signFaceId: 'j:edge:in' },
  });
  const conflict = compile([add]);
  expect(conflict.conflicts).toMatchObject([{ faceId: 'j:edge:in', destinationId: 'to-e' }]);
  expect([...conflict.conflicts[0]!.outgoingEdgeIds].sort()).toEqual(['east', 'west']);
  expect(outcome(conflict)).toMatchObject({ failure: { code: 'conflicting-directions' } });
  expect(outcome(compile([add, remove]))).toMatchObject({ failure: { code: 'blocked', cause: 'wrong-way' } });
});
test('production printed revisions ignore hidden edge changes', () => {
  const a = face('j', 'in', 'east'),
    b = face('j', 'north', 'east'),
    c = face('s', 'in', 'in');
  const spec = (...faces: SignFace[]): SignageSpecification => ({
    eventId: event.id,
    compilerVersion: '1',
    faces,
    conflicts: [],
    unsigned: [],
  });
  const changed = { ...b, directions: b.directions.map((d) => ({ ...d, turn: 'left' as const })) };
  const after = spec(face('j', 'in', 'north'), changed);
  const result = api.compareSignage(spec(a, b, c), after);
  expect(result.faces.map((f) => [f.faceId, f.status])).toEqual([
    [a.id, 'unchanged'],
    [b.id, 'modified'],
    [c.id, 'obsolete'],
  ]);
  expect(result.faces[1]).toMatchObject({ destinationIds: ['to-e'] });
  expect(api.compareSignage(after, spec(a, b, c)).faces[2]?.status).toBe('required');
});
test('production closure removes step-free access and reopening restores print', () => {
  const change = api.applyVenueChanges(event, [{ kind: 'close-edge', edgeId: edge('east') }]);
  if (!change.ok) throw Error(JSON.stringify(change.issues));
  const before = { model: model(event), plan },
    after = { model: model(change.value), plan };
  const report = api.assessDisruption(before, after);
  // Standard visitors can still descend by lift from upstairs.
  expect(
    report.journeys
      .filter((j) => j.destinationId === 'to-e')
      .map((j) => j.effect)
      .sort(),
  ).toEqual(['became-unreachable', 'became-unreachable', 'rerouted', 'rerouted']);
  expect(report.after.unsigned).toHaveLength(4);
  expect(report.unreachableDestinationIds).toEqual([]);
  const reopened = api.applyVenueChanges(change.value, [{ kind: 'reopen-edge', edgeId: edge('east') }]);
  if (!reopened.ok) throw Error('Cannot reopen');
  expect(api.compileSignage(model(reopened.value), plan)).toEqual(report.before);
  expect(api.compareSignage(report.before, report.before).faces.map((f) => f.status)).toEqual(
    report.before.faces.map(() => 'unchanged'),
  );
});
