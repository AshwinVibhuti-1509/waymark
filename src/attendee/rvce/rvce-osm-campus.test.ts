import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  RVCE_CONFIRMED_EVENT,
  RVCE_CONFIRMED_PATH_COUNT,
  RVCE_LANDMARKS,
  RVCE_LANDMARK_OSM,
  RVCE_OSM_GEOMETRY,
  RVCE_PLACE_BY_ID,
  searchCampus,
} from './rvce-osm-campus';

it('counts the paths the owner confirmed, as recorded for each connection', () => {
  const table = readFileSync('examples/campus/rvce-confirmed/connections.csv', 'utf8');
  const confirmed = new Set([...table.matchAll(/\(path (\d+) of/g)].map((match) => match[1]));
  expect(RVCE_CONFIRMED_PATH_COUNT).toBe(confirmed.size);
  expect(RVCE_CONFIRMED_EVENT.venue.edges.every((edge) => edge.id.startsWith('path-'))).toBe(true);
});

describe('the corrections the owner gave on 24 December 2026', () => {
  const placeOf = (osm: string) => RVCE_OSM_GEOMETRY.buildings.find((b) => b.osm === osm)?.placeId;
  const found = (text: string) => searchCampus(text).map((hit) => (hit.kind === 'place' ? hit.place.id : hit.landmark.id));

  it('names each building for what it is', () => {
    expect(placeOf('way/133053007')).toBe('admin-block');
    expect(placeOf('relation/8833996')).toBe('workshops');
    expect(placeOf('relation/9662935')).toBe('chemical-engineering');
    expect(placeOf('way/581289540')).toBe('mingos-cafe');
    const name = (id: string) => RVCE_PLACE_BY_ID.get(id)?.name;
    expect([name('workshops'), name('chemical-engineering'), name('mingos-cafe'), name('big-mingos')]).toEqual([
      'Workshops', 'Chemical Engineering Dept', 'Mingos Café', 'Food Court (Big Mingos)',
    ]);
  });

  it('shows places without a confirmed path, but never sends anyone there', () => {
    expect(RVCE_LANDMARKS.map((l) => l.id)).toEqual([
      'mechanical-pg', 'ai-ml', 'mca', 'biotechnology', 'innovation-hub', 'rvu-building', 'central-computing-hub', 'mm-foods', 'mm-cafe', 'nursery',
    ]);
    const nodes = new Set<string>(RVCE_CONFIRMED_EVENT.venue.nodes.map((node) => node.id));
    expect(RVCE_LANDMARKS.filter((l) => nodes.has(l.id) || RVCE_PLACE_BY_ID.has(l.id))).toEqual([]);
    // A landmark must not take over a building that already has directions.
    expect([...RVCE_LANDMARK_OSM].filter((osm) => placeOf(osm) !== null)).toEqual([]);
  });

  it('finds departments inside a building, and says on which floor', () => {
    expect(searchCampus('chemistry')).toMatchObject([{ kind: 'place', place: { id: 'chemical-engineering' }, detail: 'Chemistry Department, first floor' }]);
    expect(searchCampus('Physics')).toMatchObject([{ kind: 'place', place: { id: 'chemical-engineering' }, detail: 'Physics Department, second floor' }]);
  });

  it('keeps places with similar names apart', () => {
    expect(found('mingos')).toEqual(['big-mingos', 'mingos-cafe']);
    expect(found('mm foods')).toEqual(['mm-foods']);
    expect(found('mm cafe')).toEqual(['mm-cafe']);
    expect(found('mechanical')).toEqual(['mechanical-pg']);
    expect(found('AI & ML')).toEqual(['ai-ml']);
    expect(found('mca')).toEqual(['mca']);
  });

  it('puts MCA, Biotechnology, the Innovation Hub and RVU on the outlines the owner chose', () => {
    const outline = (id: string) => RVCE_LANDMARKS.find((l) => l.id === id)?.outlines[0];
    const osm = (id: string) => RVCE_OSM_GEOMETRY.buildings.find((b) => b.osm === id)?.outline;
    expect(outline('mca')).toEqual(osm('way/132995519'));
    expect(outline('biotechnology')).toEqual(osm('way/1341013548'));
    expect(outline('ai-ml')).toEqual(osm('way/132995521'));
    expect(outline('innovation-hub')).toEqual(osm('way/1286468183'));
    expect(outline('rvu-building')).toEqual(osm('way/133268637'));
    expect(placeOf('way/132995520')).toBe('biotech-quadrangle');
  });

  it('knows neither Kriyakalpa nor Thoda Aur any more, but keeps the paths past them', () => {
    for (const text of ['kriyakalpa', 'kriya', 'thoda', 'aur canteen']) expect(found(text)).toEqual([]);
    const shown = JSON.stringify([RVCE_CONFIRMED_EVENT, RVCE_LANDMARKS.map(({ name, shortLabel, aliases }) => [name, shortLabel, aliases])]);
    expect(shown).not.toMatch(/thoda|kriya/i);
    const kinds = new Map(RVCE_CONFIRMED_EVENT.venue.nodes.map((node) => [String(node.id), node.kind]));
    expect([kinds.get('corridor-middle'), kinds.get('boulevard-mm-foods')]).toEqual(['junction', 'junction']);
    expect(RVCE_CONFIRMED_EVENT.venue.edges).toHaveLength(48);
  });

  it('ignores accents, in what is typed and in the names', () => {
    for (const typed of ['Mingos Cafe', 'Mingos Café', 'mingos cafe\u0301', 'MINGOS CAFÉ']) expect(found(typed)).toEqual(['mingos-cafe']);
    for (const typed of ['MM Cafe', 'MM Café']) expect(found(typed)).toEqual(['mm-cafe']);
    expect(found('café')).toEqual(found('cafe'));
    expect(found('cafe')).toEqual(['mingos-cafe', 'mm-cafe']);
    // A lone accent is no search term that matches everything.
    expect(found('\u0301')).toEqual([]);
  });

  it('keeps hostels out of search and selection', () => {
    for (const text of ['hostel', 'krishna', 'cauvery', 'residential']) expect(found(text)).toEqual([]);
    expect(RVCE_OSM_GEOMETRY.buildings.filter((b) => b.kind === 'residential' && (b.placeId !== null || RVCE_LANDMARK_OSM.has(b.osm)))).toEqual([]);
  });

  it("draws the ground with OpenStreetMap's own boundary", () => {
    const source: { elements: { id: string; tags: Record<string, string>; line: number[][] }[] } = JSON.parse(readFileSync('examples/campus/rvce-confirmed/osm-extract.json', 'utf8'));
    expect(RVCE_OSM_GEOMETRY.grounds.map((g) => g.use)).toEqual(['field', 'open']);
    for (const ground of RVCE_OSM_GEOMETRY.grounds) {
      const original = source.elements.find((element) => element.id === ground.osm);
      expect(ground.outline).toHaveLength(original!.line.length - 1);
    }
    expect(source.elements.find((element) => element.id === 'way/1313225783')?.tags).toMatchObject({ leisure: 'pitch', landuse: 'recreation_ground' });
  });
});
