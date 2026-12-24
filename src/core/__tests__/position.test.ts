import { describe, expect, it } from 'vitest';
import { asId, type DestinationId, type NetworkPlace, type PositionFix, type PositionMatch } from '../../contracts';
import { applyVenueChanges, findRouteFrom, matchPosition, projectionAt, startOptions } from '../index';
import { locate, rerouted, syntheticCampus } from '../../../examples/campus/synthetic';
import { randomSource } from './random-venue';
import { edge, model, node } from './sketch';

const { event, geography, geo } = syntheticCampus();
const NOW = 1_800_000_000_000;
/** Metres east and north of the gate. */
const ground = projectionAt({ latitude: 10, longitude: -140 });
const fixAt = (east: number, north: number, accuracy = 8, age = 1000): PositionFix => ({
  position: ground.toGeo({ east, north }),
  accuracy,
  takenAt: NOW - age,
});
const match = (...fix: Parameters<typeof fixAt>) => matchPosition(geo, fixAt(...fix), NOW);
const rejection = (result: PositionMatch) => {
  if (result.status === 'rejected') return result.reason.code;
  const { place } = result;
  return place.kind === 'node' ? { kind: place.kind, nodeId: place.nodeId } : place;
};

describe('matchPosition', () => {
  it('places a visitor on a path or at a junction', () => {
    const on = match(3, 40);
    expect(on).toMatchObject({ status: 'matched', place: { kind: 'edge', edgeId: 'gate-plaza' } });
    if (on.status === 'matched' && on.place.kind === 'edge') expect(on.place.fraction).toBeCloseTo(0.5, 2);
    expect(on.status === 'matched' && on.offset).toBeCloseTo(3, 0);
    expect(rejection(match(2, 83))).toEqual({ kind: 'node', nodeId: 'plaza' });
    expect(rejection(match(0, 215))).toEqual({ kind: 'node', nodeId: 'cafe' });
  });

  it('rejects what it cannot rely on', () => {
    expect(rejection(match(0, 40, 8, 15_001))).toBe('stale');
    expect(rejection(match(0, 40, 8, -5_001))).toBe('invalid');
    expect(rejection(match(0, 40, 31))).toBe('inaccurate');
    expect(rejection(match(0, 40, NaN))).toBe('invalid');
    expect(rejection(match(0, 40, -1))).toBe('invalid');
    expect(rejection(matchPosition(geo, { ...fixAt(0, 40), takenAt: NaN }, NOW))).toBe('invalid');
    expect(rejection(matchPosition(geo, { ...fixAt(0, 40), position: { latitude: 91, longitude: 0 } }, NOW))).toBe('invalid');
    expect(rejection(match(-45, 40))).toBe('off-network');
    expect(rejection(match(100_000, 0))).toBe('off-network');
  });

  it('does not choose between places that fit equally', () => {
    // Two paths leave the gate. Close to it, the gate is the answer; farther out, neither path is.
    expect(rejection(match(12, 14, 20))).toEqual({ kind: 'node', nodeId: 'gate' });
    const between = match(25, 28, 28);
    expect(between).toMatchObject({ status: 'rejected', reason: { code: 'ambiguous' } });
    if (between.status === 'rejected' && between.reason.code === 'ambiguous') {
      expect(between.reason.nodeIds).toEqual(['gate', 'plaza', 'east-corner']);
      expect(startOptions(geo.model, between.reason.nodeIds)[1]).toEqual({ nodeId: 'plaza', name: 'Sample Plaza' });
    }
  });

  it('an unconnected path passing a door makes the door uncertain', () => {
    const atLibrary = fixAt(-90, 150);
    expect(rejection(matchPosition(geo, atLibrary, NOW))).toEqual({ kind: 'node', nodeId: 'library-main' });
    const passing = locate(event, rerouted(geography, 'gate-east-loop', -90, 158));
    expect(rejection(matchPosition(passing, atLibrary, NOW))).toBe('ambiguous');
  });

  it('is never wrong while the phone tells the truth about its accuracy', () => {
    const random = randomSource(7);
    const edges = [...geo.edges.values()];
    const outcomes = { path: 0, junction: 0, ambiguous: 0 };
    for (let i = 0; i < 5000; i += 1) {
      const walked = edges[Math.floor(random() * edges.length)]!;
      const segment = Math.floor(random() * (walked.line.length - 1));
      const [a, b] = [walked.line[segment]!, walked.line[segment + 1]!];
      const t = random();
      const truth = { east: a.east + t * (b.east - a.east), north: a.north + t * (b.north - a.north) };
      const accuracy = 3 + random() * 27;
      const error = random() * accuracy;
      const angle = random() * 2 * Math.PI;
      const seen = { east: truth.east + error * Math.cos(angle), north: truth.north + error * Math.sin(angle) };
      const result = matchPosition(geo, { position: geo.projection.toGeo(seen), accuracy, takenAt: NOW }, NOW);

      if (result.status === 'rejected') {
        expect(result.reason.code).toBe('ambiguous');
        outcomes.ambiguous += 1;
      } else if (result.place.kind === 'edge') {
        expect(result.place.edgeId).toBe(walked.edge.id);
        outcomes.path += 1;
      } else {
        expect([walked.edge.from, walked.edge.to]).toContain(result.place.nodeId);
        const { nodeId } = result.place;
        const at = geo.nodes.get(nodeId)!;
        expect(Math.hypot(at.east - truth.east, at.north - truth.north)).toBeLessThan(2 * accuracy + 10);
        outcomes.junction += 1;
      }
    }
    expect(Math.min(...Object.values(outcomes))).toBeGreaterThan(100);
  });
});

describe('findRouteFrom', () => {
  const on = (edgeId: string, fraction: number): NetworkPlace => ({ kind: 'edge', edgeId: edge(edgeId), fraction });
  const go = (place: NetworkPlace, to: string, profile: 'standard' | 'step-free' = 'standard', venue = geo.model) =>
    findRouteFrom(venue, place, asId<DestinationId>(`to-${to}`), { profile });

  it('counts the rest of the path the visitor is on', () => {
    // Plaza is 80 from the gate; from 0.9 on, the plaza is nearer than walking back.
    expect(go(on('gate-plaza', 0.9), 'gate')).toMatchObject({ status: 'found', lead: { toNodeId: 'gate' }, route: { status: 'already-there' } });
    expect(go(on('gate-plaza', 0.1), 'cafe')).toMatchObject({ status: 'found', lead: { toNodeId: 'plaza' }, route: { status: 'found' } });
    // Hall: from the loop, forward is 163 * 0.5 + 70; back through the plaza would be longer.
    expect(go(on('gate-east-loop', 0.5), 'hall-south')).toMatchObject({ lead: { toNodeId: 'east-corner' }, route: { totalCost: 70 } });
    // To the gate: 91 * 0.03 + 240 past the library against 91 * 0.97 + 160 past the north corner.
    expect(go(on('north-library', 0.97), 'gate')).toMatchObject({ lead: { toNodeId: 'library-main' }, route: { totalCost: 240 } });
    expect(go(on('north-library', 0.9), 'gate')).toMatchObject({ lead: { toNodeId: 'north-corner' }, route: { totalCost: 160 } });
    expect(go({ kind: 'node', nodeId: node('gate') }, 'cafe')).toMatchObject({ status: 'found', lead: null });
  });

  it('keeps closures, one-way paths and confirmed step-free access', () => {
    expect(go(on('cafe-hall', 0.5), 'cafe')).toEqual({ status: 'failed', reason: { code: 'unreachable', closedEdgeIds: ['cafe-hall'] } });
    expect(go(on('gate-east-loop', 0.5), 'gate', 'step-free')).toEqual({
      status: 'failed',
      reason: { code: 'no-confirmed-step-free-route', unverifiedEdgeIds: ['gate-east-loop'] },
    });
    expect(go(on('north-hall', 0.5), 'cafe', 'step-free')).toMatchObject({ reason: { code: 'no-confirmed-step-free-route', unverifiedEdgeIds: [] } });
    expect(go(on('gate-plaza', 0.5), 'nowhere')).toMatchObject({ reason: { code: 'unknown-destination' } });
    const oneWay = model({
      ...event,
      venue: { ...event.venue, edges: event.venue.edges.map((e) => (e.id === 'gate-plaza' ? { ...e, direction: 'forward' } : e)) },
    });
    expect(go(on('gate-plaza', 0.1), 'gate', 'standard', oneWay)).toMatchObject({ lead: { toNodeId: 'plaza' }, route: { status: 'found' } });
    const off = applyVenueChanges(event, [{ kind: 'disable-destination', destinationId: asId('to-cafe') }]);
    if (!off.ok) throw new Error('must apply');
    expect(go(on('gate-plaza', 0.1), 'cafe', 'standard', model(off.value))).toMatchObject({ reason: { code: 'destination-disabled' } });
  });

  it('manual start options need no coordinates', () => {
    expect(startOptions(geo.model).map((option) => option.name)).toEqual([
      'Sample Cafe', 'Sample Gate', 'Sample Hall, North Entrance', 'Sample Hall, South Entrance', 'Sample Library, Main Entrance', 'Sample Plaza',
    ]);
  });
});
