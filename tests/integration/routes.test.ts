import { expect, test } from 'vitest';
import type { EventConfig, NavigationEdge, RouteProfile } from '../../src/contracts';
import * as api from '../../src/core';
import { project, model, query, node, edge, paths, quarterTurn } from '../fixtures/independent';

const tie: NavigationEdge = {
  ...project().event.venue.edges[0]!,
  id: edge('tie'),
  to: node('e'),
  direction: 'forward',
  cost: 2,
  stepFree: { status: 'unknown' },
};
test('hand-solved minima, ties, direction and exclusion', () => {
  const v = { ...project().event.venue, edges: [...project().event.venue.edges] };
  const solve = (a: string, b: string, p?: RouteProfile) =>
    paths(v, a, b, p).map((r) => [r.totalCost, ...r.edgeIds]);
  expect(solve('s', 'u')).toEqual([[2, 'in', 'stairs']]);
  expect(solve('u', 's', 'step-free')).toEqual([[6, 'lift', 'east', 'in']]);
  expect(solve('w', 'e')).toEqual([[2, 'west', 'east']]);
  expect(solve('e', 'w')).toEqual([]);
  expect(solve('s', 'island')).toEqual([]);
  expect(solve('j', 'j')).toEqual([[0]]);
  v.edges.push(tie);
  expect(solve('s', 'e')).toEqual([
    [2, 'tie'],
    [2, 'in', 'east'],
  ]);
  v.edges[0] = { ...v.edges[0]!, availability: { status: 'closed' } };
  expect(solve('s', 'e')).toEqual([[2, 'tie']]);
  expect(solve('s', 'e', 'step-free')).toEqual([]);
  expect(() => solve('absent', 'e')).toThrow(RangeError);
  v.edges[1] = { ...v.edges[1]!, to: node('bad') };
  expect(() => solve('s', 'e')).toThrow(RangeError);
});

for (const [from, expected] of [
  ['s', 'right'],
  ['n', 'left'],
] as const)
  test('approach ' + from, () => {
    const { nodes } = project().event.venue;
    const points = [from, 'j', 'e'].map((id) => nodes.find((n) => n.id === id)!.position);
    const a = points[0]!,
      b = points[1]!,
      c = points[2]!;
    expect(quarterTurn(a, b, c)).toBe(expected);
    expect(api.relativeTurn(api.headingBetween(a, b)!, api.headingBetween(b, c)!)).toBe(expected);
  });
test('turn boundaries and wrap', () => {
  for (const [angle, result] of [
    [20, 'straight'],
    [21, 'slight-right'],
    [60, 'slight-right'],
    [61, 'right'],
    [120, 'right'],
    [121, 'sharp-right'],
    [159, 'sharp-right'],
    [160, 'u-turn'],
    [180, 'u-turn'],
  ] as const) {
    expect(api.relativeTurn(350, (350 + angle) % 360)).toBe(result);
    expect(api.relativeTurn(10, (370 - angle) % 360)).toBe(result.replace('right', 'left'));
  }
});
test('reverse bends and unknown vertical arrival', () => {
  const { nodes } = project().event.venue;
  const a = nodes[0]!,
    b = nodes[1]!;
  const e = {
    ...project().event.venue.edges[0]!,
    bends: [
      { x: 20, y: 20 },
      { x: 20, y: 10 },
    ],
  };
  expect(api.edgeHeadings(e, a, b, b.id, false)).toEqual({ departure: 90, arrival: 270 });
  expect(api.edgeHeadings(e, a, b, a.id, true)).toEqual({ departure: null, arrival: null });
});

function check(event: EventConfig) {
  const { venue } = event;
  const graph = model(event);
  for (const { id } of venue.nodes)
    for (const target of event.destinations)
      for (const profile of ['standard', 'step-free'] as const) {
        const q = query(id, target.id, profile);
        const best = paths(venue, id, target.nodeId, profile)[0];
        const r = api.findRoute(graph, q);
        expect(api.findRoute(graph, q)).toEqual(r);
        if (id === target.nodeId) expect(r).toMatchObject({ status: 'already-there', nodeId: id });
        else if (!best) {
          const code = paths(venue, id, target.nodeId).length
            ? 'no-confirmed-step-free-route'
            : 'unreachable';
          expect(r).toMatchObject({ status: 'failed', reason: { code } });
        } else {
          if (r.status !== 'found') throw Error(JSON.stringify(r));
          expect(r, JSON.stringify(q)).toMatchObject(best);
          expect(r.distance.status).toBe('not-measured');
          expect(r.duration.status).toBe('not-measured');
          expect(r.steps).toHaveLength(r.edgeIds.length + 1);
          expect(r.steps.at(-1)).toMatchObject({ kind: 'arrive', nodeId: target.nodeId });
          r.edgeIds.forEach((edgeId, i) => {
            const e = venue.edges.find((e) => e.id === edgeId)!;
            const a = r.nodeIds[i],
              b = r.nodeIds[i + 1];
            const transition =
              a === 'u' || b === 'u'
                ? {
                    fromFloorId: a === 'u' ? 'high' : 'low',
                    toFloorId: b === 'u' ? 'high' : 'low',
                    change: a === 'u' ? 'down' : 'up',
                    by: e.kind,
                  }
                : null;
            expect(r.steps[i]).toMatchObject({
              kind: 'move',
              nodeId: a,
              toNodeId: b,
              edgeId,
              cost: e.cost,
              transition,
            });
          });
        }
      }
}
function* cases() {
  const { event } = project();
  const { venue } = event;
  let state = 2468;
  const random = () => (state = (Math.imul(state, 1664525) + 1013904223) >>> 0) / 2 ** 32;
  for (let i = 0; i < 24; i++) {
    const edges = [...venue.edges, tie].map(
      (e): NavigationEdge => ({
        ...e,
        cost: 1 + Math.floor(random() * 4),
        direction: random() < 0.5 ? 'both' : 'forward',
        availability: { status: random() < 0.2 ? 'closed' : 'open' },
      }),
    );
    const ids = venue.nodes.filter((n) => n.id !== 'u').map((n) => n.id);
    for (let j = 0; j < 4; j++) {
      const a = Math.floor(random() * ids.length);
      const b = (a + 1 + Math.floor(random() * (ids.length - 1))) % ids.length;
      edges.push({
        ...tie,
        id: edge('alt-' + j),
        from: ids[a]!,
        to: ids[b]!,
        cost: 1 + Math.floor(random() * 5),
      });
    }
    if (random() < 0.5) edges.reverse();
    yield { ...event, venue: { ...venue, edges } };
  }
}
test('seeded corpus oracle sanity and input order independence', () => {
  let count = 0;
  for (const { venue } of cases())
    for (const a of venue.nodes)
      for (const b of venue.nodes)
        for (const profile of ['standard', 'step-free'] as const) {
          const best = paths(venue, a.id, b.id, profile)[0];
          expect(paths({ ...venue, edges: [...venue.edges].reverse() }, a.id, b.id, profile)[0]).toEqual(
            best,
          );
          count++;
        }
  expect(count).toBe(2352);
});
test('production differential on seeded corpus', () => {
  for (const event of cases()) check(event);
});
test('production every single closure and unchanged graph', () => {
  const { event } = project();
  check(event);
  for (const [id, turn] of [
    ['s', 'right'],
    ['n', 'left'],
  ] as const) {
    const route = api.findRoute(model(event), query(id, 'to-e'));
    if (route.status !== 'found') throw Error(JSON.stringify(route));
    expect(route.steps[0]).toMatchObject({ turn: null });
    expect(route.steps[1]).toMatchObject({ turn, heading: 90, nodeId: 'j' });
  }
  for (const closed of event.venue.edges) {
    const edges = event.venue.edges.map(
      (e): NavigationEdge => (e === closed ? { ...e, availability: { status: 'closed' } } : e),
    );
    check({ ...event, venue: { ...event.venue, edges } });
  }
});
test('production ties by length then lexical id independent of order', () => {
  const { event } = project();
  const edges = [...event.venue.edges, tie, { ...tie, id: edge('aaa') }];
  for (const order of [edges, [...edges].reverse()]) {
    const graph = model({ ...event, venue: { ...event.venue, edges: order } });
    expect(api.findRoute(graph, query('s', 'to-e'))).toMatchObject({ status: 'found', edgeIds: ['aaa'] });
  }
});
test('production invalid references and disabled destination', () => {
  const { event } = project();
  const graph = model({
    ...event,
    destinations: event.destinations.map((d) => ({ ...d, enabled: d.id !== 'to-j' })),
  });
  for (const [a, b, code] of [
    ['bad', 'to-e', 'unknown-origin'],
    ['s', 'bad', 'unknown-destination'],
    ['s', 'to-j', 'destination-disabled'],
  ] as const)
    expect(api.findRoute(graph, query(a, b))).toMatchObject({ status: 'failed', reason: { code } });
});
test('production diagnostics and partial measurements', () => {
  const { event } = project();
  const graph = (first: Partial<NavigationEdge>) =>
    model({
      ...event,
      venue: {
        ...event.venue,
        edges: event.venue.edges.map((e) => (e.id === 'in' ? { ...e, ...first } : e)),
      },
    });
  expect(api.findRoute(graph({ availability: { status: 'closed' } }), query('s', 'to-e'))).toMatchObject({
    reason: { code: 'unreachable', closedEdgeIds: ['in'] },
  });
  expect(
    api.findRoute(graph({ stepFree: { status: 'unknown' } }), query('s', 'to-e', 'step-free')),
  ).toMatchObject({ reason: { code: 'no-confirmed-step-free-route', unverifiedEdgeIds: ['in'] } });
  const g = graph({ distance: 8, duration: 10 });
  expect(api.findRoute(g, query('s', 'to-e'))).toMatchObject({
    distance: { status: 'not-measured', unmeasuredEdgeIds: ['east'] },
    duration: { status: 'not-measured', unmeasuredEdgeIds: ['east'] },
  });
  expect(api.findRoute(g, query('s', 'to-j'))).toMatchObject({
    distance: { status: 'measured', value: 8 },
    duration: { status: 'measured', value: 10 },
  });
});
