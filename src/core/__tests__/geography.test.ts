import { describe, expect, it } from 'vitest';
import type { DiagramPoint, EventConfig, GeographyDocument, GeoPoint } from '../../contracts';
import { buildGeoModel, fitMap, parseGeography, parsePublishedEvent, pointOnMap, projectionAt, serializeDocument, toMap } from '../index';
import { locate, syntheticCampus } from '../../../examples/campus/synthetic';
import { edge, model, node } from './sketch';

const { event, geography, geo } = syntheticCampus();
const problems = (changed: unknown, of: EventConfig = event) => {
  const built = buildGeoModel(model(of), changed as GeographyDocument);
  return built.ok ? [] : built.issues.map((issue) => issue.code);
};
const withNode = (id: string, change: object): GeographyDocument => ({
  ...geography,
  nodes: geography.nodes.map((entry) => (entry.nodeId === id ? { ...entry, ...change } : entry)),
});

/** Great-circle distance, written independently of the projection. */
function haversine(a: GeoPoint, b: GeoPoint): number {
  const rad = (degrees: number) => (degrees * Math.PI) / 180;
  const h =
    Math.sin(rad(b.latitude - a.latitude) / 2) ** 2 +
    Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(rad(b.longitude - a.longitude) / 2) ** 2;
  return 2 * 6_371_008.8 * Math.asin(Math.sqrt(h));
}

describe('projection', () => {
  it.each([[0, 0], [12.9, 77.5], [-33.9, 151.2], [60, 179.999], [60, -179.999]])(
    'agrees with great-circle distances around %d, %d and converts back',
    (latitude, longitude) => {
      const projection = projectionAt({ latitude, longitude });
      for (const [east, north] of [[1, 0], [0, 1], [500, -300], [-1500, 1500]] as const) {
        const point = projection.toGeo({ east, north });
        expect(Math.abs(point.longitude)).toBeLessThanOrEqual(180);
        const expected = haversine({ latitude, longitude }, point);
        expect(Math.abs(Math.hypot(east, north) - expected)).toBeLessThan(0.002 * expected);
        const back = projection.toLocal(point);
        expect(back.east).toBeCloseTo(east, 5);
        expect(back.north).toBeCloseTo(north, 5);
      }
    },
  );
});

describe('geography document', () => {
  it('survives a round trip, and an unaware app still opens the event', () => {
    expect(parseGeography(serializeDocument(geography))).toEqual({ ok: true, document: geography, issues: [] });
    const published = { format: 'waymark.event', schemaVersion: 1, revision: 1, publishedAt: '2027-01-01T08:00:00Z', event };
    expect(parsePublishedEvent(JSON.stringify(published))).toMatchObject({ ok: true });
  });

  it('has no room for a person or their position', () => {
    for (const extra of [{ visitor: { latitude: 1, longitude: 1 } }, { fix: {} }, { progress: [] }]) {
      expect(parseGeography(JSON.stringify({ ...geography, ...extra })).ok).toBe(false);
    }
  });

  it('is refused unless every outdoor place has verified, plausible coordinates', () => {
    expect(problems(geography)).toEqual([]);
    expect(problems({ ...geography, eventId: 'other' })).toEqual(['missing-reference']);
    expect(problems({ ...geography, nodes: geography.nodes.slice(1) })).toEqual(['missing-coordinates']);
    expect(problems(withNode('cafe', { verification: { status: 'unverified' } }))).toEqual(['missing-coordinates']);
    expect(problems(withNode('cafe', { nodeId: 'nowhere' }))).toEqual(['missing-reference', 'missing-coordinates']);
    expect(problems({ ...geography, nodes: [...geography.nodes, geography.nodes[0]] })).toEqual(['duplicate-id']);
    expect(problems(withNode('cafe', { position: { latitude: NaN, longitude: 0 } }))).toEqual(['invalid-shape']);
    // Swapped by mistake (a latitude of -140 is not even possible), and a mistyped digit.
    expect(problems(withNode('cafe', { position: { latitude: -140, longitude: 10 } }))).toEqual(['invalid-shape']);
    expect(problems(withNode('cafe', { position: { latitude: 11.001889, longitude: -140 } }))).toContain('implausible-coordinates');
    expect(problems(withNode('cafe', { position: { latitude: 10.002889, longitude: -140 } }))).toContain('implausible-coordinates');
  });

  it('does not ask for coordinates indoors', () => {
    const indoors: EventConfig = {
      ...event,
      venue: {
        ...event.venue,
        floors: [...event.venue.floors, { ...event.venue.floors[0]!, id: 'hall-ground' as never, buildingId: 'sample-hall' as never }],
        nodes: event.venue.nodes.map((each) => (each.id === 'hall-north' ? { ...each, floorId: 'hall-ground' as never } : each)),
      },
    };
    const without = { ...geography, nodes: geography.nodes.filter((entry) => entry.nodeId !== 'hall-north') };
    expect(problems(without, indoors)).toEqual([]);
    expect(locate(indoors, without).edges.has(edge('hall-side'))).toBe(false);
  });

  it('is refused for a venue with nothing outdoors', () => {
    const building = { ...event.venue.floors[0]!, buildingId: 'sample-hall' as never };
    const inside = { ...event, venue: { ...event.venue, floors: [building] } };
    expect(problems({ ...geography, edges: [] }, inside)).toEqual(['missing-coordinates']);
  });
});

describe('map conversion', () => {
  const redraw = (move: (point: DiagramPoint) => DiagramPoint) =>
    locate(
      { ...event, venue: { ...event.venue, nodes: event.venue.nodes.map((each) => ({ ...each, position: move(each.position) })) } },
      geography,
    );

  it('recovers a scaled and rotated drawing', () => {
    const angle = 0.6;
    const drawing = (p: DiagramPoint) => ({
      x: 40 + 2.5 * (p.x * Math.cos(angle) - p.y * Math.sin(angle)),
      y: -7 + 2.5 * (p.x * Math.sin(angle) + p.y * Math.cos(angle)),
    });
    const turned = redraw(drawing);
    const fit = fitMap(turned);
    if (fit.status !== 'fitted') throw new Error(fit.reason);
    expect(fit.transform.worstError).toBeLessThan(0.2);
    // A place that took no part in the fit: 45 m east and 40 m north of the gate, drawn at (345, 260).
    const between = projectionAt({ latitude: 10, longitude: -140 }).toGeo({ east: 45, north: 40 });
    const expected = drawing({ x: 345, y: 260 });
    const at = toMap(turned, fit.transform, between);
    expect(Math.hypot(at.x - expected.x, at.y - expected.y)).toBeLessThan(0.5);
  });

  it('refuses drawings it cannot convert to', () => {
    const reason = (move: (point: DiagramPoint) => DiagramPoint) => {
      const fit = fitMap(redraw(move));
      return fit.status === 'failed' ? fit.reason : fit.status;
    };
    expect(reason((p) => ({ x: -p.x, y: p.y }))).toBe('mirrored');
    expect(reason((p) => (p.x === 300 && p.y === 90 ? { x: 700, y: 90 } : p))).toBe('not-to-scale');
  });

  it('draws a matched place on the line of its connection, whatever the drawing', () => {
    const bent: EventConfig = {
      ...event,
      venue: {
        ...event.venue,
        edges: event.venue.edges.map((each) => (each.id === 'gate-plaza' ? { ...each, bends: [{ x: 340, y: 300 }, { x: 340, y: 220 }] } : each)),
      },
    };
    const at = (fraction: number) => pointOnMap(model(bent), { kind: 'edge', edgeId: edge('gate-plaza'), fraction });
    expect([at(0), at(0.25), at(0.5), at(1)]).toEqual([{ x: 300, y: 300 }, { x: 340, y: 300 }, { x: 340, y: 260 }, { x: 300, y: 220 }]);
    expect(pointOnMap(geo.model, { kind: 'node', nodeId: node('cafe') })).toEqual({ x: 300, y: 90 });
  });
});
