/**
 * Authoritative RVCE Campus graph & OpenStreetMap geometry (`examples/campus/rvce-confirmed/`).
 *
 * - Single source of truth: loads `places.csv`, `connections.csv`, `details.json`, and
 *   `geometry.json` (`courses`, `roads`, `buildings`, `north`, `viewBox`, ODbL attribution)
 *   through canonical `importCampus`. Zero schematic-derived shapes remain.
 * - Map data © OpenStreetMap contributors, Open Database License (ODbL) 1.0:
 *   https://www.openstreetmap.org/copyright
 * - `points.json` is NOT surveyed: used for drawing only, never for live GPS positioning.
 * - Distances are not stated (`rough_length_m` orders routes on the map only).
 * - Both drawn staircases are `not-step-free`; all other step-free access is unchecked.
 */
import placesCsv from '../../../examples/campus/rvce-confirmed/places.csv?raw';
import connectionsCsv from '../../../examples/campus/rvce-confirmed/connections.csv?raw';
import confirmedDetails from '../../../examples/campus/rvce-confirmed/details.json';
import confirmedGeometry from '../../../examples/campus/rvce-confirmed/geometry.json';
import landmarkFile from '../../../examples/campus/rvce-confirmed/landmarks.json';
import {
  asId,
  type DestinationCategory,
  type DestinationId,
  type DiagramPoint,
  type EventId,
  type NodeId,
} from '../../contracts';
import {
  buildVenueModel,
  importCampus,
  type CampusDetails,
  type VenueModel,
} from '../../core';

export interface OsmBuilding {
  readonly osm: string;
  readonly placeId: string | null;
  readonly kind: 'place' | 'residential' | 'other';
  readonly outline: readonly DiagramPoint[];
}

export interface OsmRoad {
  readonly kind: 'road' | 'foot' | 'steps';
  readonly line: readonly DiagramPoint[];
}

export interface OsmGround {
  readonly osm: string;
  /** `open`: beside the field; OpenStreetMap maps it as parking. */
  readonly use: 'field' | 'open';
  readonly outline: readonly DiagramPoint[];
}

export interface OsmGeometry {
  readonly attribution: string;
  readonly attributionUrl: string;
  readonly licence: string;
  readonly retrieved: string;
  readonly viewBox: { readonly width: number; readonly height: number };
  readonly north: number;
  readonly plan: {
    readonly latitude: number;
    readonly longitude: number;
    readonly cos: number;
    readonly sin: number;
    readonly left: number;
    readonly top: number;
    readonly unitsPerMetre: number;
  };
  readonly drawnByHand: readonly string[];
  readonly courses: Readonly<Record<string, readonly DiagramPoint[]>>;
  readonly grounds: readonly OsmGround[];
  readonly buildings: readonly OsmBuilding[];
  readonly roads: readonly OsmRoad[];
}

const rawGeo = confirmedGeometry as OsmGeometry;

export const RVCE_OSM_GEOMETRY: OsmGeometry = rawGeo;
export const RVCE_MAP_VIEWBOX = rawGeo.viewBox;

const DETAILS: CampusDetails = {
  id: asId<EventId>(confirmedDetails.id),
  name: confirmedDetails.name,
  description: confirmedDetails.description,
  timeZone: confirmedDetails.timeZone,
  startsAt: confirmedDetails.startsAt,
  endsAt: confirmedDetails.endsAt,
  origin: { kind: 'organizer' },
};

const imported = importCampus(
  { places: placesCsv, connections: connectionsCsv, courses: rawGeo.courses },
  DETAILS,
);
if (!imported.ok) {
  throw new Error(`RVCE confirmed OSM tables failed to import: ${imported.issues.map((i) => i.message).join('; ')}`);
}

const builtModel = buildVenueModel(imported.event);
if (!builtModel.ok) {
  throw new Error(`RVCE confirmed venue model failed: ${builtModel.issues.map((i) => i.message).join('; ')}`);
}

export const RVCE_CONFIRMED_EVENT = imported.event;
export const RVCE_CONFIRMED_MODEL: VenueModel = builtModel.value;
/** One walked path may consist of several connections: `path-02-1` and `path-02-2` are both path 2. */
export const RVCE_CONFIRMED_PATH_COUNT = new Set(
  imported.event.venue.edges.flatMap((edge) => /^path-(\d+)-\d+$/.exec(edge.id)?.[1] ?? []),
).size;
export const RVCE_CONFIRMED_COST_BASIS = imported.costBasis;
export const RVCE_CONFIRMED_OMITTED = imported.omitted;

export type PlaceVisualKind =
  | 'hero'
  | 'academic'
  | 'food'
  | 'event'
  | 'sports'
  | 'health'
  | 'services'
  | 'entry'
  | 'field';

export interface RvcePublicPlace {
  readonly id: string;
  readonly placeId: NodeId;
  readonly destinationId: DestinationId;
  readonly name: string;
  readonly shortLabel: string;
  readonly kind: PlaceVisualKind;
  readonly category: DestinationCategory;
  readonly hasPolygon: boolean;
  readonly datasetId?: string;
  readonly sourceIds?: readonly string[];
  readonly note?: string;
  /** Other things visitors look for here, and where in the building they are. */
  readonly inside?: readonly { readonly name: string; readonly where: string }[];
}

const META_BY_ID: Readonly<
  Record<
    string,
    {
      readonly shortLabel: string;
      readonly kind: PlaceVisualKind;
      readonly datasetId?: string;
      readonly sourceIds?: readonly string[];
      readonly note?: string;
      readonly inside?: RvcePublicPlace['inside'];
    }
  >
> = {
  'main-entrance': {
    shortLabel: 'MAIN GATE',
    kind: 'entry',
    datasetId: 'rvce-campus-main',
    sourceIds: ['SRC-01', 'SRC-09', 'SRC-13'],
    note: 'Along Mysore Road. Approach point on path 1.',
  },
  parking: {
    shortLabel: 'PARKING',
    kind: 'services',
    note: 'Beside path 2. Check campus signage for parking rules.',
  },
  'design-thinking-huddle': {
    shortLabel: 'DTH',
    kind: 'event',
  },
  workshops: {
    shortLabel: 'WORKSHOPS',
    kind: 'academic',
    note: 'OpenStreetMap still calls this building Mechanical Engineering.',
  },
  'founder-statue': {
    shortLabel: 'STATUE',
    kind: 'entry',
  },
  'iem-auditorium': {
    shortLabel: 'IEM AUDI',
    kind: 'event',
    datasetId: 'rvce-iem-auditorium',
    sourceIds: ['SRC-04', 'SRC-05'],
    note: 'OpenStreetMap marks doors on the north and south sides.',
  },
  'biotech-quadrangle': {
    shortLabel: 'BIOTECH',
    kind: 'hero',
    sourceIds: ['SRC-10'],
  },
  'big-mingos': {
    shortLabel: 'BIG MINGOS',
    kind: 'food',
    datasetId: 'rvce-cafe-mingos',
    sourceIds: ['SRC-02', 'SRC-03', 'SRC-09'],
    note: 'RVCE Food Court, confirmed by the author (24 Dec 2026).',
  },
  'admin-block': {
    shortLabel: 'ADMIN BLOCK',
    kind: 'hero',
    sourceIds: ['SRC-01'],
    note: 'Door lies along path 2 (author and OpenStreetMap agree).',
  },
  'civil-dept': {
    shortLabel: 'CIVIL',
    kind: 'academic',
    sourceIds: ['SRC-10'],
  },
  'eee-dept': {
    shortLabel: 'EEE',
    kind: 'academic',
    sourceIds: ['SRC-10'],
  },
  'ground-corner': {
    shortLabel: 'GROUND',
    kind: 'field',
    datasetId: 'rvce-football-athletics-field',
    sourceIds: ['SRC-08'],
    note: 'Behind the Civil Dept, reaching towards CSE. Directions end at its corner; the entrance is not marked.',
  },
  'cse-dept': {
    shortLabel: 'CSE',
    kind: 'academic',
    sourceIds: ['SRC-10'],
  },
  'pe-sports-dept': {
    shortLabel: 'PE & SPORTS',
    kind: 'sports',
    sourceIds: ['SRC-08'],
  },
  'health-centre': {
    shortLabel: 'HEALTH',
    kind: 'health',
    sourceIds: ['SRC-02'],
  },
  temple: {
    shortLabel: 'TEMPLE',
    kind: 'entry',
  },
  'chemical-engineering': {
    shortLabel: 'CHEM ENGG',
    kind: 'academic',
    sourceIds: ['SRC-10'],
    inside: [
      { name: 'Chemistry Department', where: 'first floor' },
      { name: 'Physics Department', where: 'second floor' },
    ],
  },
  'telecommunication-dept': {
    shortLabel: 'TELECOM',
    kind: 'academic',
    sourceIds: ['SRC-10'],
  },
  'ece-dept': {
    shortLabel: 'ECE',
    kind: 'academic',
    sourceIds: ['SRC-10'],
  },
  'mingos-cafe': {
    shortLabel: 'MINGOS CAFÉ',
    kind: 'food',
    note: 'Small building beside the Telecommunication Dept, facing the pathway. Not the Food Court.',
  },
  'new-library': {
    shortLabel: 'NEW LIBRARY',
    kind: 'hero',
    note: 'The library for visitors (path 20, confirmed 24 Dec 2026). Door is not marked in OpenStreetMap.',
  },
  'ise-aerospace-dept': {
    shortLabel: 'ISE & AERO',
    kind: 'academic',
    sourceIds: ['SRC-10'],
  },
  'mathematics-dept': {
    shortLabel: 'MATHS',
    kind: 'academic',
    sourceIds: ['SRC-10'],
  },
};

const POLYGON_PLACE_IDS = new Set<string>(
  rawGeo.buildings.map((b) => b.placeId).filter((id): id is string => id !== null),
);

/** All public confirmed destinations derived strictly from `RVCE_CONFIRMED_EVENT`. */
export const RVCE_PUBLIC_PLACES: readonly RvcePublicPlace[] = RVCE_CONFIRMED_EVENT.destinations.map((d) => {
  const id = d.nodeId as string;
  const meta = META_BY_ID[id];
  return {
    id,
    placeId: d.nodeId,
    destinationId: d.id,
    name: d.name,
    shortLabel: meta?.shortLabel ?? d.name,
    kind: meta?.kind ?? 'academic',
    category: d.category,
    hasPolygon: POLYGON_PLACE_IDS.has(id),
    ...(meta?.datasetId ? { datasetId: meta.datasetId } : {}),
    ...(meta?.sourceIds ? { sourceIds: meta.sourceIds } : {}),
    ...(meta?.note ? { note: meta.note } : {}),
    ...(meta?.inside ? { inside: meta.inside } : {}),
  };
});

export const RVCE_PLACE_BY_ID = new Map<string, RvcePublicPlace>(
  RVCE_PUBLIC_PLACES.map((p) => [p.id, p]),
);

/** Shown on the map and found by search, but without directions: no path to it is confirmed. */
export interface RvceLandmark {
  readonly id: string;
  readonly name: string;
  readonly shortLabel: string;
  readonly kind: PlaceVisualKind;
  readonly aliases: readonly string[];
  readonly note: string;
  readonly outlines: readonly (readonly DiagramPoint[])[];
  /** Outline this place lies in front of, when it has none of its own. */
  readonly inFrontOf: readonly DiagramPoint[] | null;
}

const outlineOf = (osm: string): readonly DiagramPoint[] => {
  const found = rawGeo.buildings.find((b) => b.osm === osm);
  if (!found) throw new Error(`landmarks.json: no outline ${osm}`);
  return found.outline;
};

export const RVCE_LANDMARKS: readonly RvceLandmark[] = landmarkFile.landmarks.map((l) => ({
  id: l.id,
  name: l.name,
  shortLabel: l.label,
  kind: l.kind as PlaceVisualKind,
  aliases: l.aliases,
  note: l.note,
  outlines: l.osm.map(outlineOf),
  inFrontOf: l.inFrontOf === undefined ? null : outlineOf(l.inFrontOf),
}));

export const RVCE_LANDMARK_OSM: ReadonlySet<string> = new Set(landmarkFile.landmarks.flatMap((l) => l.osm));
export const RVCE_RESIDENTIAL_LABEL = {
  text: landmarkFile.residential.label,
  outline: outlineOf(landmarkFile.residential.osm),
};

export type RvceSearchHit =
  | { readonly kind: 'place'; readonly place: RvcePublicPlace; readonly detail: string | null }
  | { readonly kind: 'landmark'; readonly landmark: RvceLandmark };

/** Lower case without accents, so that "Cafe" finds "Café" and the other way round. */
export function searchable(text: string): string {
  return text.normalize('NFD').replace(/\p{Diacritic}/gu, '').toLowerCase();
}

/** Finds places by name, by what is inside them, and landmarks without directions. */
export function searchCampus(text: string): readonly RvceSearchHit[] {
  const wanted = searchable(text.trim());
  if (!wanted) return [];
  const has = (value: string) => searchable(value).includes(wanted);
  const places = RVCE_PUBLIC_PLACES.flatMap((place): RvceSearchHit[] => {
    const inside = place.inside?.find(({ name }) => has(name));
    if (inside) return [{ kind: 'place', place, detail: `${inside.name}, ${inside.where}` }];
    return has(place.name) || has(place.shortLabel) ? [{ kind: 'place', place, detail: null }] : [];
  });
  const landmarks = RVCE_LANDMARKS.filter((l) => [l.name, l.shortLabel, ...l.aliases].some(has));
  return [...places, ...landmarks.map((landmark): RvceSearchHit => ({ kind: 'landmark', landmark }))];
}
