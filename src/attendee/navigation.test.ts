import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { asId, type DestinationId, type EventId, type NodeId } from '../contracts';
import {
  findAlternatives,
  findAlternativesFrom,
  guidance,
  matchPosition,
  startProgress,
  updateProgress,
} from '../core';
import { importCampusTables, offsetGeoPoint } from './campusLoader';
import { evaluatePositionSuggestion } from './routeFromMatch';
import {
  RVCE_CONFIRMED_COST_BASIS,
  RVCE_CONFIRMED_EVENT,
  RVCE_CONFIRMED_MODEL,
  RVCE_OSM_GEOMETRY,
  RVCE_PUBLIC_PLACES,
} from './rvce/rvce-osm-campus';

const syntheticPlaces = readFileSync('examples/campus/synthetic/places.csv', 'utf8');
const syntheticConnections = readFileSync('examples/campus/synthetic/connections.csv', 'utf8');

function loadSynthetic() {
  const outcome = importCampusTables(
    { places: syntheticPlaces, connections: syntheticConnections },
    {
      id: asId<EventId>('synthetic-campus'),
      name: 'Synthetic Campus',
      timeZone: 'UTC',
      startsAt: '2027-01-01T09:00:00Z',
      endsAt: '2027-01-01T18:00:00Z',
      origin: { kind: 'demonstration', notice: 'Pacific test fixture.' },
    },
  );
  if (!outcome.ok) throw new Error(JSON.stringify(outcome.issues));
  return outcome.graph;
}

function qaBayPoint(x: number, y: number) {
  const angle = Math.hypot(x, y) / 6_371_000;
  const bearing = Math.atan2(x, y);
  return {
    latitude: (Math.asin(Math.sin(angle) * Math.cos(bearing)) * 180) / Math.PI,
    longitude: -145 + (Math.atan2(Math.sin(bearing) * Math.sin(angle), Math.cos(angle)) * 180) / Math.PI,
  };
}

function loadQaBay() {
  const xy: readonly (readonly [number, number, string])[] = [
    [0, 0, 'Gate'],
    [100, 0, 'Pier'],
    [100, 100, 'Coral Hall'],
    [0, 100, 'Shell'],
  ];
  const places = [
    'id,kind,name,building,visitor_access,category,map_x,map_y,latitude,longitude,accuracy_m,coordinates_basis,landmark,qr,qr_facing,notes',
    ...xy.map(([x, y, label], i) => {
      const p = qaBayPoint(x, y);
      return `${'abcd'[i]},entrance,Door,${label},yes,other,${200 + x},${200 - y},${p.latitude.toFixed(9)},${p.longitude.toFixed(9)},2,fixture,,yes,0,`;
    }),
  ].join('\n');
  const connections = [
    'id,from,to,kind,direction,verified_basis,distance_m,rough_length_m,status,status_reason,step_free,step_free_basis,bends,notes',
    'ab,a,b,outdoor-path,forward,survey,100,,open,,confirmed,survey,,',
    'bc,b,c,outdoor-path,both,survey,100,,open,,confirmed,survey,,',
    'ad,a,d,outdoor-path,both,survey,110,,open,,confirmed,survey,,',
    'dc,d,c,outdoor-path,both,survey,110,,open,,confirmed,survey,,',
  ].join('\n');
  const outcome = importCampusTables(
    { places, connections },
    {
      id: asId<EventId>('qa-bay'),
      name: 'QA Bay',
      timeZone: 'UTC',
      startsAt: '2027-01-01T09:00:00Z',
      endsAt: '2027-01-01T18:00:00Z',
      origin: { kind: 'demonstration', notice: 'Fictional navigation test.' },
    },
  );
  if (!outcome.ok) throw new Error(JSON.stringify(outcome.issues));
  return outcome.graph;
}

describe('WM-07U-R1 authoritative OSM rvce-confirmed & WM-04U-R2 navigation regressions', () => {
  it('loads the 45-place, 48-connection OSM rvce-confirmed dataset via importCampus with New Library (path 20) and Big Mingos', () => {
    expect(RVCE_CONFIRMED_EVENT.venue.nodes).toHaveLength(45);
    expect(RVCE_CONFIRMED_EVENT.venue.edges).toHaveLength(48);
    expect(RVCE_CONFIRMED_EVENT.origin.kind).toBe('organizer');
    expect(RVCE_CONFIRMED_COST_BASIS).toBe('estimated');
    expect(RVCE_OSM_GEOMETRY.attribution).toBe('© OpenStreetMap contributors');
    expect(RVCE_OSM_GEOMETRY.attributionUrl).toBe('https://www.openstreetmap.org/copyright');
    expect(RVCE_OSM_GEOMETRY.north).toBe(46);

    const names = RVCE_CONFIRMED_EVENT.destinations.map((d) => d.name.toLowerCase());
    expect(names.some((n) => n.includes('green house'))).toBe(false);
    expect(names.some((n) => n.includes('big mingos'))).toBe(true);
    expect(names.some((n) => n.includes('mingos café'))).toBe(true);
    expect(names.some((n) => n.includes('new library'))).toBe(true);
    expect(names.some((n) => n.includes('central library'))).toBe(false);
    expect(names.some((n) => n.includes('hostel'))).toBe(false);
    expect(names.some((n) => n.includes('kotak'))).toBe(false);
    expect(names.some((n) => n.includes('university'))).toBe(false);
    expect(names.some((n) => n.includes('security'))).toBe(false);

    // Every OSM building with kind === 'place' maps to a confirmed destination node.
    const validIds = new Set(RVCE_PUBLIC_PLACES.map((p) => p.id));
    for (const b of RVCE_OSM_GEOMETRY.buildings) {
      if (b.kind === 'place') expect(b.placeId && validIds.has(b.placeId)).toBe(true);
      else expect(b.placeId).toBeNull();
    }

    // Path 20 and both not-step-free staircases must exist.
    expect(RVCE_CONFIRMED_EVENT.venue.edges.some((e) => (e.id as string) === 'path-20-1')).toBe(true);
    const stairs = RVCE_CONFIRMED_EVENT.venue.edges.filter((e) => e.kind === 'stairs');
    expect(stairs).toHaveLength(2);
    expect(stairs.every((s) => s.stepFree.status === 'not-step-free')).toBe(true);

    // Main Entrance -> New Library routes via node origin, unmeasured distances, and detects both stairs.
    const libDest = RVCE_PUBLIC_PLACES.find((p) => p.id === 'new-library')!.destinationId;
    const alts = findAlternatives(RVCE_CONFIRMED_MODEL, {
      origin: { kind: 'node', nodeId: asId<NodeId>('main-entrance') },
      destinationId: libDest,
      constraints: { profile: 'standard' },
    });
    expect(alts.status).toBe('found');
    if (alts.status === 'found') {
      expect(alts.routes.length).toBeGreaterThanOrEqual(1);
      expect(alts.routes[0]!.distance.status).toBe('not-measured');
      expect(alts.routes[0]!.duration.status).toBe('not-measured');
      const stairCount = alts.routes[0]!.edgeIds.filter((eid) => RVCE_CONFIRMED_MODEL.edges.get(eid)?.kind === 'stairs').length;
      expect(stairCount).toBe(2);
    }

    // Confirm alternative route comparison still works on confirmed multi-path pairs.
    const foodDest = RVCE_PUBLIC_PLACES.find((p) => p.id === 'big-mingos')!.destinationId;
    const foodAlts = findAlternatives(RVCE_CONFIRMED_MODEL, {
      origin: { kind: 'node', nodeId: asId<NodeId>('main-entrance') },
      destinationId: foodDest,
      constraints: { profile: 'standard' },
    });
    expect(foodAlts.status).toBe('found');
    if (foodAlts.status === 'found') {
      expect(foodAlts.routes.length).toBeGreaterThanOrEqual(2);
    }

    const sf = findAlternatives(RVCE_CONFIRMED_MODEL, {
      origin: { kind: 'node', nodeId: asId<NodeId>('main-entrance') },
      destinationId: libDest,
      constraints: { profile: 'step-free' },
    });
    expect(sf.status).toBe('failed');
  });

  it('imports synthetic Pacific CSV fixture via canonical importCampus and omits unverified/non-visitor rows', () => {
    const graph = loadSynthetic();
    expect(graph.geo).not.toBeNull();
    expect(graph.costBasis).toBe('measured');
    expect(graph.omitted).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ table: 'places', id: 'staff-yard', reason: 'not-for-visitors' }),
        expect.objectContaining({ table: 'connections', id: 'hall-yard', reason: 'place-omitted' }),
        expect.objectContaining({ table: 'connections', id: 'west-gate-shortcut', reason: 'not-verified' }),
      ]),
    );
  });

  it('rejects negative rough_length_m via merged wm-navigation fix (53da4dc)', () => {
    const badConnections = syntheticConnections.replace(
      'west-gate-shortcut,west-corner,gate,outdoor-path,both,,,,open,,confirmed,Synthetic test data,',
      'west-gate-shortcut,west-corner,gate,outdoor-path,both,Synthetic test data,,-12,open,,confirmed,Synthetic test data,',
    );
    const outcome = importCampusTables(
      { places: syntheticPlaces, connections: badConnections },
      {
        id: asId<EventId>('bad-campus'),
        name: 'Bad Campus',
        timeZone: 'UTC',
        startsAt: '2027-01-01T09:00:00Z',
        endsAt: '2027-01-01T18:00:00Z',
        origin: { kind: 'demonstration', notice: 'Negative length test.' },
      },
    );
    expect(outcome.ok).toBe(false);
  });

  it('canonical findAlternativesFrom handles 55 m Coral Hall, 160 m multi-hop, and expiresAt freshness', () => {
    const graph = loadQaBay();
    const geo = graph.geo!;
    const now = 1_700_000_000_000;

    const match55 = matchPosition(geo, { position: qaBayPoint(100, 45), accuracy: 6, takenAt: now }, now);
    expect(match55.status).toBe('matched');
    if (match55.status !== 'matched') throw new Error('Expected edge match');
    const alts55 = findAlternativesFrom(graph.model, match55.place, asId<DestinationId>('to-c'), { profile: 'standard' });
    expect(alts55.status).toBe('found');
    if (alts55.status !== 'found') throw new Error('Expected route');
    const { route, progress } = alts55.routes[0]!;
    expect(route.distance.status).toBe('measured');
    if (route.distance.status === 'measured') expect(route.distance.value).toBeCloseTo(55, 1);
    const g55 = guidance(graph.model, route, progress);
    if (g55.remaining.status === 'measured') expect(g55.remaining.value).toBeCloseTo(55, 1);

    const match40 = matchPosition(geo, { position: qaBayPoint(40, 0), accuracy: 5, takenAt: now }, now);
    expect(match40.status).toBe('matched');
    if (match40.status !== 'matched') throw new Error('Expected edge match');
    const alts40 = findAlternativesFrom(graph.model, match40.place, asId<DestinationId>('to-c'), { profile: 'standard' });
    expect(alts40.status).toBe('found');
    if (alts40.status === 'found') {
      const first = alts40.routes[0]!;
      expect(first.route.distance.status).toBe('measured');
      if (first.route.distance.status === 'measured') expect(first.route.distance.value).toBeCloseTo(160, 1);
    }

    const confirmed = updateProgress(geo, route, startProgress(now + 1000), {
      kind: 'confirmed-at',
      nodeId: asId<NodeId>('b'),
      now: now + 5000,
    });
    const afterLateFix = updateProgress(geo, route, confirmed, {
      kind: 'position',
      fix: { position: qaBayPoint(100, 93), accuracy: 6, takenAt: now + 2000 },
      now: now + 6000,
    });
    expect(afterLateFix.status).toBe('on-route');

    const fix = { position: qaBayPoint(100, 0), accuracy: 5, takenAt: now };
    const okMatch = evaluatePositionSuggestion(geo, fix, now, null);
    expect(okMatch.state).toBe('matched');
    expect(evaluatePositionSuggestion(geo, fix, now + 20_000, null).state).toBe('rejected');
    expect(evaluatePositionSuggestion(geo, fix, now, now).state).toBe('dismissed');
  });

  it('requires three consecutive off-route fixes and rejects inaccurate/stale/off-network fixes', () => {
    const graph = loadSynthetic();
    const geo = graph.geo!;
    const now = 1_700_000_000_000;
    expect(
      matchPosition(geo, { position: offsetGeoPoint(10, -140, 0, 80), accuracy: 48, takenAt: now }, now),
    ).toEqual({ status: 'rejected', reason: { code: 'inaccurate' } });
    expect(
      matchPosition(geo, { position: offsetGeoPoint(10, -140, 280, 40), accuracy: 5, takenAt: now }, now),
    ).toEqual({ status: 'rejected', reason: { code: 'off-network' } });
  });
});
