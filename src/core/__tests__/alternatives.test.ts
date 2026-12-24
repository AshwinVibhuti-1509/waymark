import { describe, expect, it } from 'vitest';
import type { EventConfig, RouteFound, RouteProfile } from '../../contracts';
import { findAlternatives, findRoute } from '../index';
import { RoutePlanner } from '../routing/planner';
import { simplePaths } from '../routing/simple-paths';
import { randomEvent, randomSource, shuffled } from './random-venue';
import { allPaths, costsByRelaxation } from './reference';
import { closed, confirmed, model, node, query, sketch } from './sketch';

const profiles: readonly RouteProfile[] = ['standard', 'step-free'];

describe("Yen's algorithm", () => {
  it('yields every simple path of random venues once, in the documented order', () => {
    let compared = 0;
    for (let seed = 1; seed <= 150; seed += 1) {
      const event = randomEvent(seed, 7, 14);
      const planner = new RoutePlanner(model(event));
      for (const profile of profiles) {
        const paths = [...simplePaths(planner.distances(node('n6'), profile), node('n0'), Infinity)];
        const expected = allPaths(event, 'n0', 'n6', profile);
        expect(paths.map((path) => path.map((hop) => hop.edge.id)), `seed ${seed}`).toEqual(expected.map((path) => path.edgeIds));
        compared += expected.length;
      }
    }
    expect(compared).toBeGreaterThan(1000);
  });

  it('a weight limit removes exactly the paths above it', () => {
    for (let seed = 1; seed <= 40; seed += 1) {
      const event = randomEvent(seed, 7, 14);
      const planner = new RoutePlanner(model(event));
      const limit = 6;
      const paths = [...simplePaths(planner.distances(node('n6'), 'standard'), node('n0'), limit * 8 + 7)];
      const expected = allPaths(event, 'n0', 'n6', 'standard').filter((path) => path.cost <= limit);
      expect(paths.map((path) => path.map((hop) => hop.edge.id)), `seed ${seed}`).toEqual(expected.map((path) => path.edgeIds));
    }
  });
});

const pathCost = (event: EventConfig, ids: readonly string[]) =>
  ids.reduce((sum, id) => sum + event.venue.edges.find((edge) => edge.id === id)!.cost, 0);

/** The documented selection, applied to a complete list of paths. */
function expectedChoice(event: EventConfig, profile: RouteProfile, count: number): readonly (readonly string[])[] {
  const all = allPaths(event, 'n0', 'n7', profile);
  const best = all[0]!;
  const chosen = [best];
  for (const path of all.slice(1)) {
    if (chosen.length === count) break;
    if (path.cost > 1.5 * best.cost) continue;
    const common = (other: typeof path) => pathCost(event, path.edgeIds.filter((id) => other.edgeIds.includes(id)));
    if (chosen.some((other) => common(other) > 0.7 * Math.min(path.cost, other.cost))) continue;
    let detour = false;
    for (let i = 0; i < path.edgeIds.length; i += 1) {
      if (best.edgeIds.includes(path.edgeIds[i]!)) continue;
      let end = i;
      while (end < path.edgeIds.length && !best.edgeIds.includes(path.edgeIds[end]!)) end += 1;
      const direct = costsByRelaxation(event, path.nodes[end]!, profile).get(path.nodes[i]!)!;
      if (pathCost(event, path.edgeIds.slice(i, end)) > 1.5 * direct) detour = true;
      i = end;
    }
    if (!detour) chosen.push(path);
  }
  return chosen.map((path) => path.edgeIds);
}

const found = (result: ReturnType<typeof findAlternatives>): readonly RouteFound[] =>
  result.status === 'found' ? result.routes : [];

describe('findAlternatives', () => {
  it('chooses what the documented rules choose, on random venues', () => {
    let several = 0;
    for (let seed = 1; seed <= 200; seed += 1) {
      const event = randomEvent(seed, 8, 18);
      const venue = model(event);
      for (const profile of profiles) {
        const asked = query('n0', 'n7', profile);
        const result = findAlternatives(venue, asked);
        const single = findRoute(venue, asked);
        if (single.status !== 'found') {
          expect(result).toEqual(single);
          continue;
        }
        const routes = found(result);
        expect(routes[0]).toEqual(single);
        expect(routes.map((route) => route.edgeIds), `seed ${seed} ${profile}`).toEqual(expectedChoice(event, profile, 3));
        if (routes.length > 1) several += 1;
        for (const route of routes) {
          expect(new Set(route.nodeIds).size).toBe(route.nodeIds.length);
          for (const id of route.edgeIds) {
            const edge = venue.edges.get(id)!;
            expect(edge.availability.status).toBe('open');
            if (profile === 'step-free') expect(edge.stepFree.status).toBe('confirmed');
          }
        }
      }
    }
    expect(several).toBeGreaterThan(50);
  });

  it('does not depend on the order of the document', () => {
    for (let seed = 1; seed <= 30; seed += 1) {
      const event = randomEvent(seed, 10, 24);
      const random = randomSource(seed);
      const mixed = {
        ...event,
        venue: { ...event.venue, nodes: shuffled(event.venue.nodes, random), edges: shuffled(event.venue.edges, random) },
      };
      expect(findAlternatives(model(mixed), query('n0', 'n7'))).toEqual(findAlternatives(model(event), query('n0', 'n7')));
    }
  });

  const nodes = { a: [0, 0], b: [10, 0], c: [20, 0], u: [10, 9], d: [10, -9] } as const;
  it('offers another way round, but not a loop off the main way', () => {
    const venue = sketch(nodes, [
      ['ab', 'a', 'b', { cost: 50 }],
      ['bc', 'b', 'c', { cost: 50 }],
      ['au', 'a', 'u', { cost: 60 }],
      ['uc', 'u', 'c', { cost: 60 }],
      // Leaves the best route at b and returns at c for four times the cost.
      ['bd', 'b', 'd', { cost: 45 }],
      ['dc', 'd', 'c', { cost: 45 }],
    ]);
    const routes = found(findAlternatives(venue, query('a', 'c')));
    expect(routes.map((route) => route.edgeIds)).toEqual([['ab', 'bc'], ['au', 'uc']]);
  });

  it('closing the best way promotes the alternative, and step-free drops an unconfirmed one', () => {
    const edges = (shut: boolean) =>
      [
        ['ab', 'a', 'b', { cost: 5, ...confirmed, ...(shut ? closed : {}) }],
        ['bc', 'b', 'c', { cost: 5, ...confirmed }],
        ['au', 'a', 'u', { cost: 6 }],
        ['uc', 'u', 'c', { cost: 6, ...confirmed }],
      ] as const;
    const ids = (shut: boolean, profile: RouteProfile) =>
      found(findAlternatives(sketch(nodes, edges(shut)), query('a', 'c', profile))).map((route) => route.edgeIds[0]);
    expect(ids(false, 'standard')).toEqual(['ab', 'au']);
    expect(ids(true, 'standard')).toEqual(['au']);
    expect(ids(false, 'step-free')).toEqual(['ab']);
    expect(ids(true, 'step-free')).toEqual([]);
  });

  it('says so when it stops looking among near-copies', () => {
    // Twelve blocks in a row, each with two parallel connections: 4096 equal routes.
    const line = Object.fromEntries(Array.from({ length: 13 }, (_, i) => [`p${i}`, [i * 10, 0] as const]));
    const pairs = Array.from({ length: 12 }, (_, i) => ['x', 'y'].map((side) => [`${side}${i}`, `p${i}`, `p${i + 1}`] as const));
    const result = findAlternatives(sketch(line, pairs.flat()), query('p0', 'p12'), { count: 5, maxShared: 0.01 });
    expect(result).toMatchObject({ status: 'found', complete: false });
  });
});
