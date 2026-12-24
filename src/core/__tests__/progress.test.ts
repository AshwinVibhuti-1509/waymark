import { describe, expect, it } from 'vitest';
import type { GeographyDocument, PositionFix, RouteFound, RouteProgress } from '../../contracts';
import { applyVenueChanges, findRoute, guidance, projectionAt, startProgress, updateProgress, type GeoModel } from '../index';
import { locate, rerouted, syntheticCampus } from '../../../examples/campus/synthetic';
import { randomSource } from './random-venue';
import { edge, node } from './sketch';

const { event, geography, geo } = syntheticCampus();
const T0 = 1_800_000_000_000;
const ground = projectionAt({ latitude: 10, longitude: -140 });

function route(from: string, to: string, on: GeoModel = geo): RouteFound {
  const result = findRoute(on.model, {
    origin: { kind: 'node', nodeId: node(from) },
    destinationId: `to-${to}` as never,
    constraints: { profile: 'standard' },
  });
  if (result.status !== 'found') throw new Error(result.status);
  return result;
}

/** Feeds fixes one second apart, given in metres from the gate. */
function walker(path: RouteFound, on: GeoModel = geo) {
  let progress = startProgress();
  let now = T0;
  const send = (fix: Partial<PositionFix>, east: number, north: number) => {
    now += 1000;
    const full = { position: ground.toGeo({ east, north }), accuracy: 6, takenAt: now, ...fix };
    progress = updateProgress(on, path, progress, { kind: 'position', fix: full, now });
    return progress;
  };
  return {
    at: (east: number, north: number, accuracy = 6) => send({ accuracy }, east, north),
    send,
    confirm: (id: string) => (progress = updateProgress(on, path, progress, { kind: 'confirmed-at', nodeId: node(id) })),
    now: () => now,
  };
}
const brief = ({ status, reason, leg }: RouteProgress) => [status, reason, leg];

describe('route progress', () => {
  const toCafe = route('gate', 'cafe');

  it('follows the visitor, announces what comes next and ends on arrival', () => {
    expect(toCafe.nodeIds).toEqual(['gate', 'plaza', 'north-corner', 'cafe']);
    const walk = walker(toCafe);
    const half = walk.at(2, 40);
    expect(brief(half)).toEqual(['on-route', null, 0]);
    const shown = guidance(geo.model, toCafe, half);
    expect(shown.current).toEqual(toCafe.steps[0]);
    expect(shown.next).toEqual(toCafe.steps[1]);
    expect(shown.distanceToNext).toBeCloseTo(40, 0);
    expect(shown.remaining).toEqual({ status: 'measured', value: expect.closeTo(40 + 80 + 50, 0) });

    expect(brief(walk.at(1, 110))).toEqual(['on-route', null, 1]);
    expect(brief(walk.at(0, 180))).toEqual(['on-route', null, 2]);
    // 14 m away: the last instruction is "You have arrived", but only once that is certain.
    expect(brief(walk.at(0, 195, 12))).toEqual(['arriving', null, 2]);
    const end = walk.at(1, 206);
    expect(brief(end)).toEqual(['arrived', null, 2]);
    expect(guidance(geo.model, toCafe, end)).toMatchObject({ current: { kind: 'arrive' }, next: null, distanceToNext: 0 });
    // Final, even if the visitor strolls on or scans something else.
    expect(walk.at(0, 40)).toEqual(end);
    expect(walk.confirm('gate')).toEqual(end);
  });

  it('noisy fixes within the claimed accuracy cause no false alarm and no jitter', () => {
    const random = randomSource(3);
    const metres = ({ leg, fraction }: RouteProgress) => [0, 80, 160][leg]! + fraction * [80, 80, 50][leg]!;
    for (let run = 0; run < 100; run += 1) {
      const walk = walker(toCafe);
      let previous = startProgress();
      for (let metre = 0; metre <= 210; metre += 1.4) {
        const accuracy = 4 + random() * 10;
        const error = random() * accuracy;
        const angle = random() * 2 * Math.PI;
        const next = walk.at(error * Math.cos(angle), metre + error * Math.sin(angle), accuracy);
        expect(next.status).not.toBe('off-route');
        // It steps back only when a better fix corrects a worse one by more than the noise.
        const back = metres(previous) - metres(next);
        expect(back <= 1e-9 || back > 8).toBe(true);
        expect(Math.abs(metres(next) - metre)).toBeLessThan(32);
        if (next.status === 'arrived') expect(210 - metre).toBeLessThanOrEqual(20);
        previous = next;
      }
      expect(walk.at(0, 210).status).toBe('arrived');
    }
  });

  it('reports a wrong turn after three reliable fixes, not one, and recovers', () => {
    const walk = walker(toCafe);
    walk.at(0, 78);
    expect(brief(walk.at(35, 80))).toEqual(['uncertain', 'away-from-route', 0]);
    expect(walk.at(45, 80).status).toBe('uncertain');
    expect(walk.send({ accuracy: 200 }, 55, 80)).toMatchObject({ status: 'uncertain', reason: 'inaccurate', deviations: 2 });
    expect(walk.at(65, 80)).toMatchObject({ status: 'off-route', reason: null, deviations: 3 });
    expect(walk.at(2, 100)).toMatchObject({ status: 'on-route', leg: 1, deviations: 0 });
  });

  it('measures progress in walking direction, also against the direction of a connection', () => {
    const walk = walker(route('cafe', 'gate'));
    expect(walk.at(0, 200)).toMatchObject({ leg: 0, fraction: expect.closeTo(0.2, 1) });
    expect(walk.at(0, 20)).toMatchObject({ leg: 2, fraction: expect.closeTo(0.75, 1) });
    expect(walk.at(0, 2).status).toBe('arrived');
  });

  it('walking beside the path, just beyond the noise, is not leaving the route', () => {
    const walk = walker(toCafe);
    for (let i = 0; i < 10; i += 1) expect(walk.at(15, 40)).toMatchObject({ status: 'uncertain', reason: 'away-from-route', deviations: 0 });
  });

  it('a single stray fix is forgotten', () => {
    const walk = walker(toCafe);
    for (let i = 0; i < 10; i += 1) {
      expect(walk.at(60, 40).status).toBe('uncertain');
      expect(walk.at(0, 40).status).toBe('on-route');
    }
  });

  it('ignores stale, late and repeated fixes', () => {
    const walk = walker(toCafe);
    const before = walk.at(0, 60);
    expect(walk.send({ takenAt: walk.now() - 20_000 }, 0, 100)).toEqual(before);
    const resumed = walk.at(0, 62);
    expect(walk.send({ takenAt: walk.now() - 500 }, 0, 100)).toEqual(resumed);
  });

  it('accepts that the visitor turned back', () => {
    const walk = walker(toCafe);
    walk.at(0, 120);
    expect(brief(walk.at(0, 40))).toEqual(['on-route', null, 0]);
  });

  it('works by scanned or chosen places alone, without coordinates', () => {
    const confirm = (state: RouteProgress, id: string) =>
      updateProgress(null, toCafe, state, { kind: 'confirmed-at', nodeId: node(id) });
    const at = confirm(startProgress(), 'plaza');
    expect(at).toMatchObject({ status: 'on-route', leg: 1, fraction: 0 });
    expect(guidance(geo.model, toCafe, at).current).toEqual(toCafe.steps[1]);
    expect(confirm(at, 'library-main')).toMatchObject({ status: 'off-route', offRouteNodeId: 'library-main' });
    expect(confirm(at, 'cafe').status).toBe('arrived');
    const fix = { position: { latitude: 10, longitude: -140 }, accuracy: 5, takenAt: T0 };
    expect(updateProgress(null, toCafe, at, { kind: 'position', fix, now: T0 })).toBe(at);
  });

  it('does not claim a distance that was not measured', () => {
    const unmeasured = locate(
      { ...event, venue: { ...event.venue, edges: event.venue.edges.map((e) => (e.id === 'plaza-north' ? { ...e, distance: undefined } : e)) } },
      geography,
    );
    const path = route('gate', 'cafe', unmeasured);
    const shown = guidance(unmeasured.model, path, startProgress());
    expect(shown.distanceToNext).toBe(80);
    expect(shown.remaining).toEqual({ status: 'not-measured', unmeasuredEdgeIds: ['plaza-north'] });
  });

  it('says nothing about a visitor who went indoors, and picks them up outside', () => {
    // The stretch between plaza and north corner becomes the inside of a building.
    const inner = { ...event.venue.floors[0]!, id: 'inside' as never, buildingId: 'sample-hall' as never };
    const extra = (id: string, y: number) => ({ ...event.venue.nodes[1]!, id: node(id), name: id, floorId: inner.id, position: { x: 300, y } });
    const base = event.venue.edges.find((e) => e.id === 'plaza-north')!;
    const through = {
      ...event,
      venue: {
        ...event.venue,
        floors: [...event.venue.floors, inner],
        nodes: [...event.venue.nodes, extra('door-a', 210), extra('door-b', 150)],
        edges: [
          ...event.venue.edges.filter((e) => e.id !== 'plaza-north'),
          { ...base, id: edge('in-a'), to: node('door-a'), cost: 1, distance: 10 },
          { ...base, id: edge('in-b'), from: node('door-a'), to: node('door-b'), cost: 1, distance: 60 },
          { ...base, id: edge('in-c'), from: node('door-b'), cost: 1, distance: 10 },
        ],
      },
    };
    const partly = locate(through, geography as GeographyDocument);
    const path = route('gate', 'cafe', partly);
    expect(path.edgeIds).toEqual(['gate-plaza', 'in-a', 'in-b', 'in-c', 'north-cafe']);
    const walk = walker(path, partly);
    walk.at(0, 79);
    for (let i = 0; i < 5; i += 1) expect(walk.at(40, 120)).toMatchObject({ status: 'uncertain', reason: 'indoors', deviations: 0 });
    expect(walk.confirm('door-a').leg).toBe(2);
    expect(walk.at(0, 80)).toMatchObject({ status: 'uncertain', reason: 'indoors', leg: 2 });
    expect(brief(walk.at(0, 180))).toEqual(['on-route', null, 4]);
  });

  it('a route past itself keeps to the stretch the visitor is on', () => {
    // Gate, plaza, west corner, library, north corner, cafe: the plaza lies beside no later leg,
    // so close plaza-north and make the coarse fix reach both sides of the block.
    const shut = applyVenueChanges(event, [{ kind: 'close-edge', edgeId: edge('plaza-north') }, { kind: 'close-edge', edgeId: edge('north-hall') }]);
    if (!shut.ok) throw new Error('must apply');
    const around = locate(shut.value, geography);
    const path = route('gate', 'cafe', around);
    expect(path.nodeIds).toEqual(['gate', 'plaza', 'west-corner', 'library-main', 'north-corner', 'cafe']);
    const walk = walker(path, around);
    walk.at(0, 40);
    expect(walk.at(-45, 82).leg).toBe(1);
    expect(walk.at(-90, 110).leg).toBe(2);
    expect(walk.at(-45, 156).leg).toBe(3);

    // Where a later stretch runs beside an earlier one, only the visitor knows which it is.
    const beside = locate(shut.value, rerouted(geography, 'north-library', 12, 50));
    const again = walker(route('gate', 'cafe', beside), beside);
    again.at(0, 40);
    expect(again.at(-45, 80).leg).toBe(1);
    expect(again.at(6, 50)).toMatchObject({ status: 'uncertain', reason: 'ambiguous', leg: 1 });
  });
});
