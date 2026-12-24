import { describe, expect, it, vi } from 'vitest';
import type { EventConfig, RouteFound, RouteProfile, RouteResult } from '../../contracts';
import { buildVenueModel, findRoute } from '../index';
import { randomEvent, randomSource, shuffled } from './random-venue';
import { bestPathByEnumeration, costsByRelaxation } from './reference';
import { closed, confirmed, CROSS_EDGES, CROSS_NODES, model, node, oneWay, query, sketch, sketchEvent, steps, to } from './sketch';

// Thousands of cases: seconds on a slow or busy computer, where the default limit is 5.
vi.setConfig({ testTimeout: 60_000 });

const PROFILES: readonly RouteProfile[] = ['standard', 'step-free'];

function found(result: RouteResult): RouteFound {
  if (result.status !== 'found') throw new Error(`expected a route, got ${JSON.stringify(result)}`);
  return result;
}

describe('path selection', () => {
  const line = { a: [0, 0], b: [10, 0], c: [20, 0] } as const;

  it('prefers the lower cost over fewer edges', () => {
    const venue = sketch(line, [['ab', 'a', 'b', { cost: 2 }], ['bc', 'b', 'c', { cost: 2 }], ['ac', 'a', 'c', { cost: 5 }]]);
    expect(found(findRoute(venue, query('a', 'c')))).toMatchObject({ edgeIds: ['ab', 'bc'], nodeIds: ['a', 'b', 'c'], totalCost: 4 });
  });

  it('breaks cost ties by fewer edges, then by edge id', () => {
    const fewer = sketch(line, [['ab', 'a', 'b'], ['bc', 'b', 'c'], ['z-direct', 'a', 'c', { cost: 2 }]]);
    expect(found(findRoute(fewer, query('a', 'c'))).edgeIds).toEqual(['z-direct']);
    const parallel = sketch(line, [['ab2', 'a', 'b'], ['ab1', 'a', 'b']]);
    expect(found(findRoute(parallel, query('a', 'b'))).edgeIds).toEqual(['ab1']);
  });

  it('respects one-way edges', () => {
    const venue = sketch(line, [['ab', 'a', 'b', oneWay]]);
    expect(found(findRoute(venue, query('a', 'b'))).edgeIds).toEqual(['ab']);
    expect(findRoute(venue, query('b', 'a'))).toMatchObject({ status: 'failed', reason: { code: 'unreachable', closedEdgeIds: [] } });
  });

  it('avoids closed edges and names them when nothing else is left', () => {
    const edges = [['ab', 'a', 'b', closed], ['bc', 'b', 'c']] as const;
    expect(findRoute(sketch(line, edges), query('a', 'c'))).toMatchObject({
      status: 'failed',
      reason: { code: 'unreachable', closedEdgeIds: ['ab'] },
    });
    const withDetour = sketch(line, [...edges, ['ac', 'a', 'c', { cost: 9 }]]);
    expect(found(findRoute(withDetour, query('a', 'c'))).edgeIds).toEqual(['ac']);
  });

  it('starts from a node as well as from a checkpoint', () => {
    const venue = sketch(line, [['ab', 'a', 'b']]);
    const route = found(findRoute(venue, { ...query('a', 'b'), origin: { kind: 'node', nodeId: node('a') } }));
    expect(route.steps[0]).toMatchObject({ turn: null, heading: 90, text: 'Go towards B.' });
  });
});

describe('outcomes that are not routes', () => {
  const event = sketchEvent({ a: [0, 0], b: [10, 0] }, [['ab', 'a', 'b']]);
  const venue = model({
    ...event,
    destinations: event.destinations.map((d) => (d.id === to('b') ? { ...d, enabled: false } : d)),
  });

  it.each([
    ['unknown-origin', query('nowhere', 'a')],
    ['unknown-origin', { ...query('a', 'a'), origin: { kind: 'node', nodeId: node('nowhere') } }],
    ['unknown-destination', query('a', 'nowhere')],
    ['destination-disabled', query('a', 'b')],
  ] as const)('%s', (code, request) => {
    expect(findRoute(venue, request)).toEqual({ status: 'failed', query: request, reason: { code } });
  });

  it('already-there', () => {
    expect(findRoute(venue, query('a', 'a'))).toMatchObject({ status: 'already-there', nodeId: 'a' });
  });
});

describe('step-free routes', () => {
  const nodes = { a: [0, 0], b: [10, 0], c: [20, 0] } as const;

  it('take a longer confirmed way', () => {
    const venue = sketch(nodes, [['short', 'a', 'c', { ...steps, cost: 1 }], ['ab', 'a', 'b', confirmed], ['bc', 'b', 'c', confirmed]]);
    expect(found(findRoute(venue, query('a', 'c'))).edgeIds).toEqual(['short']);
    expect(found(findRoute(venue, query('a', 'c', 'step-free'))).edgeIds).toEqual(['ab', 'bc']);
  });

  it('never use an unverified edge, but name it', () => {
    const venue = sketch(nodes, [['short', 'a', 'c', steps], ['ab', 'a', 'b', confirmed], ['bc', 'b', 'c']]);
    expect(findRoute(venue, query('a', 'c', 'step-free'))).toMatchObject({
      status: 'failed',
      reason: { code: 'no-confirmed-step-free-route', unverifiedEdgeIds: ['bc'] },
    });
  });

  it('report nothing to verify when only steps lead there', () => {
    const venue = sketch(nodes, [['ac', 'a', 'c', steps]]);
    expect(findRoute(venue, query('a', 'c', 'step-free'))).toMatchObject({
      reason: { code: 'no-confirmed-step-free-route', unverifiedEdgeIds: [] },
    });
  });
});

describe('instructions', () => {
  it('turn relative to the way the visitor came', () => {
    const venue = sketch(CROSS_NODES, CROSS_EDGES);
    const turnAtCentre = (from: string) => found(findRoute(venue, query(from, 'e'))).steps[1];
    expect(turnAtCentre('s')).toMatchObject({ turn: 'right', heading: 90, text: 'Turn right towards E.' });
    expect(turnAtCentre('n')).toMatchObject({ turn: 'left', heading: 90, text: 'Turn left towards E.' });
    expect(turnAtCentre('w')).toMatchObject({ turn: 'straight', heading: 90, text: 'Go straight towards E.' });
  });

  it('describe a change of level and use the exit heading after it', () => {
    const venue = sketch({ a: [0, 0], up: [0, 0, 1], b: [10, 0, 1] }, [
      ['lift', 'a', 'up', { ...confirmed, kind: 'lift', exitHeading: { atTo: 180 } }],
      ['hall', 'up', 'b'],
    ]);
    expect(found(findRoute(venue, query('a', 'b'))).steps).toMatchObject([
      {
        turn: null,
        heading: null,
        transition: { fromFloorId: 'level-0', toFloorId: 'level-1', change: 'up', by: 'lift' },
        text: 'Take the lift up to Level 1.',
      },
      { turn: 'left', heading: 90, transition: null },
      { kind: 'arrive', text: 'You have arrived at B.' },
    ]);
  });

  it('claim no turn when the exit heading is unknown', () => {
    const venue = sketch({ a: [0, 0], up: [0, 0, 1], b: [10, 0, 1] }, [['st', 'a', 'up', { ...steps, kind: 'stairs' }], ['hall', 'up', 'b']]);
    expect(found(findRoute(venue, query('a', 'b'))).steps[1]).toMatchObject({ turn: null, heading: 90, text: 'Go towards B.' });
  });
});

describe('physical totals', () => {
  const nodes = { a: [0, 0], b: [10, 0], c: [20, 0] } as const;
  it('exist only if every edge was measured', () => {
    const venue = sketch(nodes, [['ab', 'a', 'b', { distance: 12.5, duration: 10 }], ['bc', 'b', 'c', { distance: 7.5 }]]);
    expect(found(findRoute(venue, query('a', 'c')))).toMatchObject({
      distance: { status: 'measured', value: 20 },
      duration: { status: 'not-measured', unmeasuredEdgeIds: ['bc'] },
    });
  });
});

describe('invalid graphs never reach the router', () => {
  const event = sketchEvent({ a: [0, 0], b: [10, 0] }, [['ab', 'a', 'b']]);
  const withEdge = (extra: object): EventConfig => ({
    ...event,
    venue: { ...event.venue, edges: [{ ...event.venue.edges[0]!, ...extra }] },
  });
  it.each([{ cost: NaN }, { cost: 0 }, { cost: -1 }, { cost: 0.5 }, { cost: Infinity }, { to: node('ghost') }, { to: node('a') }])(
    'refuses %j',
    (extra) => expect(buildVenueModel(withEdge(extra)).ok).toBe(false),
  );
});

describe('against independent reference algorithms', () => {
  it('matches full enumeration, including tie-breaks, on 300 small random venues', () => {
    let routes = 0;
    for (let seed = 1; seed <= 300; seed += 1) {
      const event = randomEvent(seed, 7, 12);
      const venue = model(event);
      for (const from of event.venue.nodes) {
        for (const target of event.venue.nodes) {
          if (from.id === target.id) continue;
          for (const profile of PROFILES) {
            const expected = bestPathByEnumeration(event, from.id, target.id, profile);
            const actual = findRoute(venue, query(from.id, target.id, profile));
            const label = `seed ${seed}, ${from.id} to ${target.id}, ${profile}`;
            if (!expected) {
              expect(actual.status, label).toBe('failed');
              continue;
            }
            routes += 1;
            expect(found(actual).edgeIds, label).toEqual(expected.edgeIds);
            expect(found(actual).totalCost, label).toBe(expected.cost);
          }
        }
      }
    }
    expect(routes).toBeGreaterThan(5_000);
  });

  it('matches Bellman-Ford costs on larger random venues', () => {
    for (let seed = 1; seed <= 10; seed += 1) {
      const event = randomEvent(seed, 80, 200);
      const venue = model(event);
      for (const target of event.venue.nodes.slice(0, 5)) {
        for (const profile of PROFILES) {
          const costs = costsByRelaxation(event, target.id, profile);
          for (const from of event.venue.nodes) {
            const route = findRoute(venue, query(from.id, target.id, profile));
            const cost = route.status === 'found' ? route.totalCost : route.status === 'already-there' ? 0 : undefined;
            expect(cost).toBe(costs.get(from.id));
          }
        }
      }
    }
  });

  it('does not depend on the order of the document', () => {
    for (let seed = 1; seed <= 30; seed += 1) {
      const event = randomEvent(seed, 12, 30);
      const random = randomSource(seed);
      const reordered: EventConfig = {
        ...event,
        destinations: shuffled(event.destinations, random),
        checkpoints: shuffled(event.checkpoints, random),
        venue: { ...event.venue, nodes: shuffled(event.venue.nodes, random), edges: shuffled(event.venue.edges, random) },
      };
      for (const from of event.venue.nodes) {
        expect(findRoute(model(reordered), query(from.id, 'n0'))).toEqual(findRoute(model(event), query(from.id, 'n0')));
      }
    }
  });
});

