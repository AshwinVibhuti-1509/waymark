import { describe, expect, it, vi } from 'vitest';
import type { DestinationId, NetworkPlace, PositionFix, RouteProfile } from '../../contracts';
import {
  findAlternatives,
  findAlternativesFrom,
  findRoute,
  findWalkFrom,
  guidance,
  matchPosition,
  projectionAt,
  startProgress,
  updateProgress,
} from '../index';
import { syntheticCampus } from '../../../examples/campus/synthetic';
import { randomEvent, randomSource } from './random-venue';
import { costsByRelaxation } from './reference';
import { edge, model, node, to } from './sketch';

// Thousands of cases: seconds on a slow or busy computer, where the default limit is 5.
vi.setConfig({ testTimeout: 60_000 });

/* Starting between two places, and what a confirmation is worth. Found by Codex (WM-04Q-R1). */

const { geo } = syntheticCampus();
const T0 = 1_800_000_000_000;
const ground = projectionAt({ latitude: 10, longitude: -140 });
const fixAt = (east: number, north: number, accuracy = 5, takenAt = T0): PositionFix => ({
  position: ground.toGeo({ east, north }),
  accuracy,
  takenAt,
});
const standard = { profile: 'standard' } as const;
function placeAt(...at: Parameters<typeof fixAt>): NetworkPlace {
  const match = matchPosition(geo, fixAt(...at), at[3] ?? T0);
  if (match.status !== 'matched') throw new Error(match.reason.code);
  return match.place;
}
function walkFrom(place: NetworkPlace, destination: string) {
  const walk = findWalkFrom(geo.model, place, to(destination), standard);
  if (walk.status !== 'found') throw new Error(walk.status);
  return walk;
}
const remaining = (walk: ReturnType<typeof walkFrom>, progress = walk.progress) => {
  const { remaining: left } = guidance(geo.model, walk.route, progress);
  if (left.status !== 'measured') throw new Error('expected measured lengths');
  return left.value;
};

describe('a walk that starts between two places', () => {
  it('55 m before the door is a walk of 55 m, not an arrival', () => {
    const walk = walkFrom(placeAt(-90, 95), 'library-main');
    expect(walk.lead).toMatchObject({ edgeId: 'west-library', toNodeId: 'library-main' });
    expect(walk.route.nodeIds).toEqual(['west-corner', 'library-main']);
    expect(walk.route.steps.map((step) => step.kind)).toEqual(['move', 'arrive']);
    expect(walk.route.steps[0]!.text).toBe(walk.lead!.text);
    expect(walk.route.distance).toEqual({ status: 'measured', value: expect.closeTo(55, 0) });
    expect(remaining(walk)).toBeCloseTo(55, 0);
    expect(walk.progress.status).toBe('on-route');

    const next = updateProgress(geo, walk.route, walk.progress, { kind: 'position', fix: fixAt(-90, 96, 5, T0 + 1), now: T0 + 1 });
    expect(next.status).toBe('on-route');
  });

  it('counts the way to the next corner, and knows the turn there', () => {
    const walk = walkFrom(placeAt(0, 32), 'hall-south');
    expect(walk.route.nodeIds).toEqual(['gate', 'plaza', 'east-corner', 'hall-south']);
    expect(remaining(walk)).toBeCloseTo(48 + 90 + 70, 0);
    expect(walk.route.steps[0]).toMatchObject({ turn: null });
    expect(walk.route.steps[1]).toMatchObject({ turn: 'right' });
  });

  it('following it exactly is never off the route, and arrival is stated only within 20 m', () => {
    let walks = 0;
    for (const { edge: start, line } of geo.edges.values()) {
      if (start.availability.status === 'closed') continue;
      for (const fraction of [0.25, 0.5, 0.75]) {
        for (const destination of geo.model.destinations.keys()) {
          const walk = findWalkFrom(geo.model, { kind: 'edge', edgeId: start.id, fraction }, destination, standard);
          if (walk.status !== 'found') throw new Error(`${start.id} to ${destination}: ${walk.status}`);
          expect(line.length).toBeGreaterThan(1);
          const points = alongRoute(walk.route.edgeIds, walk.route.nodeIds, walk.progress.fraction);
          const goal = points.at(-1)!;
          let { progress } = walk;
          let left = remaining(walk);
          expect(left).toBeCloseTo(walk.route.distance.status === 'measured' ? walk.route.distance.value : NaN, 6);
          points.forEach((point, i) => {
            const now = T0 + (i + 1) * 1000;
            const fix = { position: geo.projection.toGeo(point), accuracy: 5, takenAt: now };
            progress = updateProgress(geo, walk.route, progress, { kind: 'position', fix, now });
            const metres = Math.hypot(point.east - goal.east, point.north - goal.north);
            expect(['on-route', 'arriving', 'arrived'], `${start.id} ${fraction} to ${destination}`).toContain(progress.status);
            if (progress.status === 'arrived') expect(metres).toBeLessThanOrEqual(20);
            expect(remaining(walk, progress)).toBeLessThanOrEqual(left + 1e-6);
            left = remaining(walk, progress);
          });
          expect(progress.status).toBe('arrived');
          walks += 1;
        }
      }
    }
    expect(walks).toBeGreaterThan(150);
  });

  /** Points about 5 m apart on the ground, from part-way along the first connection. */
  function alongRoute(edgeIds: readonly string[], nodeIds: readonly string[], fraction: number) {
    return edgeIds.flatMap((id, leg) => {
      const located = geo.edges.get(edge(id))!;
      const line = located.edge.from === nodeIds[leg] ? located.line : [...located.line].reverse();
      const lengths = line.slice(1).map((end, i) => Math.hypot(end.east - line[i]!.east, end.north - line[i]!.north));
      const total = lengths.reduce((sum, length) => sum + length, 0);
      const count = Math.ceil(total / 5);
      return Array.from({ length: count + 1 }, (_, i) => i / count)
        .filter((t) => leg > 0 || t >= fraction)
        .map((t) => {
          let left = t * total;
          let i = 0;
          while (i < lengths.length - 1 && left > lengths[i]!) left -= lengths[i++]!;
          const [a, b, part] = [line[i]!, line[i + 1]!, left / lengths[i]!];
          return { east: a.east + (b.east - a.east) * part, north: a.north + (b.north - a.north) * part };
        });
    });
  }

  it('is the cheapest walk on random venues, by an independent reference', () => {
    let found = 0;
    for (let seed = 1; seed <= 150; seed += 1) {
      const event = randomEvent(seed, 8, 14);
      const venue = model(event);
      const random = randomSource(seed);
      for (const profile of ['standard', 'step-free'] as const satisfies readonly RouteProfile[]) {
        const costs = costsByRelaxation(event, 'n0', profile);
        for (const start of event.venue.edges) {
          const fraction = 0.05 + 0.9 * random();
          const place = { kind: 'edge', edgeId: start.id, fraction } as const;
          const walk = findWalkFrom(venue, place, to('n0'), { profile });
          const usable = start.availability.status === 'open' && (profile === 'standard' || start.stepFree.status === 'confirmed');
          const ahead = (1 - fraction) * start.cost + (costs.get(start.to) ?? Infinity);
          const back = start.direction === 'both' ? fraction * start.cost + (costs.get(start.from) ?? Infinity) : Infinity;
          const best = usable ? Math.min(ahead, back) : Infinity;
          expect(walk.status, `seed ${seed} ${start.id}`).toBe(best === Infinity ? 'failed' : 'found');
          if (walk.status !== 'found') continue;
          const { route, progress } = walk;
          expect(route.edgeIds[0]).toBe(start.id);
          expect(route.totalCost - progress.fraction * start.cost).toBeCloseTo(best, 9);
          expect(route.steps).toHaveLength(route.edgeIds.length + 1);
          const others = findAlternativesFrom(venue, place, to('n0'), { profile });
          if (others.status !== 'found') throw new Error(others.status);
          expect(others.routes[0]).toEqual({ route, progress });
          // No alternative turns round at the end and walks back over the same connection.
          for (const each of others.routes) expect(new Set(each.route.edgeIds).size).toBe(each.route.edgeIds.length);
          route.edgeIds.forEach((id, i) => {
            const used = venue.edges.get(id)!;
            const ends = [route.nodeIds[i], route.nodeIds[i + 1]];
            const forward = used.from === ends[0] && used.to === ends[1];
            expect(forward || (used.direction === 'both' && used.to === ends[0] && used.from === ends[1])).toBe(true);
          });
          found += 1;
        }
      }
    }
    expect(found).toBeGreaterThan(1000);
  });

  it('gives every alternative the same start', () => {
    const place = placeAt(0, 32);
    const result = findAlternativesFrom(geo.model, place, to('library-main'), standard);
    if (result.status !== 'found') throw new Error(result.status);
    const { route, progress } = walkFrom(place, 'library-main');
    expect(result.routes[0]).toEqual({ route, progress });
    expect(result.routes.map((each) => each.route.nodeIds)).toEqual([
      ['gate', 'plaza', 'west-corner', 'library-main'],
      ['gate', 'plaza', 'north-corner', 'library-main'],
    ]);
    for (const each of result.routes) expect(each.progress).toEqual(progress);

    const last = findAlternativesFrom(geo.model, placeAt(-90, 95), to('library-main'), standard);
    expect(last).toMatchObject({ status: 'found', routes: [{ route: { edgeIds: ['west-library'] } }] });
    const atNode = { kind: 'node', nodeId: node('gate') } as const;
    const plain = findAlternatives(geo.model, { origin: atNode, destinationId: to('library-main'), constraints: standard });
    expect(findAlternativesFrom(geo.model, atNode, to('library-main'), standard)).toMatchObject({
      status: 'found',
      routes: plain.status === 'found' ? plain.routes.map((each) => ({ route: each, progress: startProgress() })) : [],
    });
    const nowhere = 'to-nowhere' as DestinationId;
    expect(findAlternativesFrom(geo.model, place, nowhere, standard)).toEqual({ status: 'failed', reason: { code: 'unknown-destination' } });
  });
});

describe('being at the destination', () => {
  const library = to('library-main');
  const from = (place: NetworkPlace) => findWalkFrom(geo.model, place, library, standard);

  it('a coarse fix near the door asks, a precise one or a confirmation states', () => {
    const coarse = placeAt(-90, 180, 28);
    expect(from(coarse)).toEqual({ status: 'near-destination', nodeId: 'library-main', within: expect.closeTo(58, 0) });
    expect(findAlternativesFrom(geo.model, coarse, library, standard).status).toBe('near-destination');
    expect(from(placeAt(-90, 152, 6))).toEqual({ status: 'already-there', nodeId: 'library-main' });
    expect(from({ kind: 'node', nodeId: node('library-main') })).toEqual({ status: 'already-there', nodeId: 'library-main' });
  });

  it('is never stated from more than 20 m away while the phone tells the truth', () => {
    const random = randomSource(11);
    const seen = { 'already-there': 0, 'near-destination': 0, found: 0 };
    for (let i = 0; i < 8000; i += 1) {
      const truth = { east: -90 + (random() - 0.5) * 80, north: 150 + (random() - 0.5) * 80 };
      const accuracy = 3 + random() * 27;
      const [error, angle] = [random() * accuracy, random() * 2 * Math.PI];
      const match = matchPosition(geo, fixAt(truth.east + error * Math.cos(angle), truth.north + error * Math.sin(angle), accuracy), T0);
      if (match.status !== 'matched') continue;
      const { status } = from(match.place);
      // The door itself, 90 m west and 150 m north of the gate; coordinates are rounded to 0.1 m.
      if (status === 'already-there') expect(Math.hypot(truth.east + 90, truth.north - 150)).toBeLessThanOrEqual(20.2);
      if (status !== 'failed') seen[status] += 1;
    }
    expect(Math.min(...Object.values(seen))).toBeGreaterThan(100);
  });
});

describe('a confirmation outranks older readings', () => {
  const route = findRoute(geo.model, { origin: { kind: 'node', nodeId: node('gate') }, destinationId: to('cafe'), constraints: standard });
  if (route.status !== 'found') throw new Error(route.status);
  const position = (fix: PositionFix, now: number) => ({ kind: 'position', fix, now }) as const;

  it.each([1, 10_000, 14_999, 20_000, 60_000])('taken %d ms before the scan, delivered after it', (age) => {
    const scanned = updateProgress(geo, route, startProgress(), { kind: 'confirmed-at', nodeId: node('north-corner'), now: T0 });
    expect(scanned).toMatchObject({ status: 'on-route', leg: 2, fraction: 0 });
    expect(updateProgress(geo, route, scanned, position(fixAt(0, 40, 5, T0 - age), T0 + 5))).toEqual(scanned);
    expect(updateProgress(geo, route, scanned, position(fixAt(0, 180, 5, T0 + 1000), T0 + 1000)).leg).toBe(2);
  });

  it('the start of a route counts as a confirmation if its time is given', () => {
    const started = startProgress(T0);
    expect(updateProgress(geo, route, started, position(fixAt(60, 40, 5, T0 - 5000), T0 + 5))).toEqual(started);
  });

  it('a confirmation never makes the last fix count again', () => {
    const moved = updateProgress(geo, route, startProgress(), position(fixAt(0, 40, 5, T0), T0));
    const early = updateProgress(geo, route, moved, { kind: 'confirmed-at', nodeId: node('plaza'), now: T0 - 5000 });
    expect(early.lastFixAt).toBe(T0);
  });

  it('a lost signal shows when the last fix is sent again', () => {
    const fix = fixAt(0, 40);
    const moved = updateProgress(geo, route, startProgress(), position(fix, T0));
    expect(updateProgress(geo, route, moved, position(fix, T0 + 15_000))).toEqual(moved);
    expect(updateProgress(geo, route, moved, position(fix, T0 + 15_001))).toEqual({ ...moved, status: 'uncertain', reason: 'stale' });
  });

  it('a match says when it expires, and is refused from then on', () => {
    const fix = fixAt(0, 40);
    const match = matchPosition(geo, fix, T0);
    if (match.status !== 'matched') throw new Error('must match');
    expect(matchPosition(geo, fix, match.expiresAt - 1).status).toBe('matched');
    expect(matchPosition(geo, fix, match.expiresAt)).toEqual({ status: 'rejected', reason: { code: 'stale' } });
  });

  it('a walk that comes back past its far end continues from there', () => {
    // From the one-way west side of a block, the visitor has to go round to a place behind them.
    const event = randomless();
    const venue = model(event);
    const walk = findWalkFrom(venue, { kind: 'edge', edgeId: edge('ab'), fraction: 0.5 }, to('z'), standard);
    if (walk.status !== 'found') throw new Error(walk.status);
    expect(walk.route.nodeIds).toEqual(['a', 'b', 'c', 'a', 'z']);
    const again = updateProgress(null, walk.route, walk.progress, { kind: 'confirmed-at', nodeId: node('a') });
    expect(again).toMatchObject({ status: 'on-route', leg: 3 });
  });

  function randomless() {
    const event = randomEvent(1, 4, 0);
    const [a, b, c, z] = event.venue.nodes;
    const rename = [a!, b!, c!, z!].map((each, i) => ({ ...each, id: node('abcz'[i]!), floorId: a!.floorId, position: { x: i * 10, y: (i % 2) * 10 } }));
    const way = (id: string, direction: 'both' | 'forward') => ({
      id: edge(id), from: node(id[0]!), to: node(id[1]!), direction, kind: 'corridor', cost: 5,
      availability: { status: 'open' }, stepFree: { status: 'unknown' },
    }) as const;
    return {
      ...event,
      venue: { ...event.venue, nodes: rename, edges: [way('ab', 'forward'), way('bc', 'forward'), way('ca', 'forward'), way('az', 'both')] },
      destinations: rename.map((each) => ({ id: to(each.id), nodeId: each.id, name: each.id, category: 'other', enabled: true }) as const),
      checkpoints: [],
    };
  }
});
