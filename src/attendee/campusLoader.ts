/**
 * Campus CSV import, synthetic outdoor fixture loader, and optional event geography loader.
 *
 * Uses only the canonical engine (`importCampus`, `buildVenueModel`, `buildGeoModel`,
 * `parseGeography`, `fitMap`). Never fabricates RVCE coordinates or routes.
 */
import {
  LIMITS,
  asId,
  type EventConfig,
  type EventId,
  type GeographyDocument,
  type PublishedEventDocument,
  type ValidationIssue,
} from '../contracts';
import {
  buildGeoModel,
  buildVenueModel,
  fitMap,
  importCampus,
  parseGeography,
  type CampusDetails,
  type GeoModel,
  type MapFit,
  type OmittedRow,
  type VenueModel,
} from '../core';

export const SYNTHETIC_EVENT_ID = asId<EventId>('synthetic-campus');

export const SYNTHETIC_NOTICE =
  'Synthetic Pacific Ocean test campus (10°N, 140°W) loaded from examples/campus/synthetic/. NOT RVCE geography.';

export interface LoadedCampusGraph {
  readonly event: EventConfig;
  readonly eventDoc: PublishedEventDocument;
  readonly model: VenueModel;
  readonly geography: GeographyDocument | null;
  readonly geo: GeoModel | null;
  readonly mapFit: MapFit | null;
  readonly omitted: readonly OmittedRow[];
  readonly costBasis: 'measured' | 'estimated' | 'equal' | 'drawn';
  readonly warnings: readonly ValidationIssue[];
  readonly geoIssues: readonly ValidationIssue[];
}

export type CampusImportOutcome =
  | { readonly ok: true; readonly graph: LoadedCampusGraph }
  | { readonly ok: false; readonly issues: readonly ValidationIssue[] };

export function importCampusTables(
  tables: { readonly places: string; readonly connections: string },
  details: CampusDetails,
): CampusImportOutcome {
  const imported = importCampus(tables, details);
  if (!imported.ok) return { ok: false, issues: imported.issues };

  const venue = buildVenueModel(imported.event);
  if (!venue.ok) return { ok: false, issues: venue.issues };

  let geo: GeoModel | null = null;
  let mapFit: MapFit | null = null;
  let geoIssues: readonly ValidationIssue[] = [];
  if (imported.geography) {
    const builtGeo = buildGeoModel(venue.value, imported.geography);
    if (builtGeo.ok) {
      geo = builtGeo.value;
      mapFit = fitMap(builtGeo.value);
    } else {
      geoIssues = builtGeo.issues;
    }
  }

  const eventDoc: PublishedEventDocument = {
    format: 'waymark.event',
    schemaVersion: 1,
    publishedAt: details.startsAt,
    revision: 1,
    event: imported.event,
  };

  return {
    ok: true,
    graph: {
      event: imported.event,
      eventDoc,
      model: venue.value,
      geography: imported.geography,
      geo,
      mapFit,
      omitted: imported.omitted,
      costBasis: imported.costBasis,
      warnings: imported.issues,
      geoIssues,
    },
  };
}

/** Lazy-loads the explicitly fictional Pacific Ocean CSV fixture via the real `importCampus` pipeline. */
export async function loadSyntheticCampus(): Promise<CampusImportOutcome> {
  const [placesMod, connectionsMod] = await Promise.all([
    import('../../examples/campus/synthetic/places.csv?raw'),
    import('../../examples/campus/synthetic/connections.csv?raw'),
  ]);

  const details: CampusDetails = {
    id: SYNTHETIC_EVENT_ID,
    name: 'Synthetic Outdoor Campus (Pacific Fixture)',
    timeZone: 'UTC',
    startsAt: '2027-01-01T09:00:00Z',
    endsAt: '2027-01-01T18:00:00Z',
    origin: { kind: 'demonstration', notice: SYNTHETIC_NOTICE },
  };

  return importCampusTables({ places: placesMod.default, connections: connectionsMod.default }, details);
}

export interface GeographyLoadResult {
  readonly geo: GeoModel | null;
  readonly geography: GeographyDocument | null;
  readonly mapFit: MapFit | null;
  readonly note: string | null;
}

/**
 * Optionally fetches `events/{eventId}.geo.json` alongside a published event.
 * Missing files (404) cleanly leave `geo: null` so QR/manual navigation continues unaffected.
 */
export async function loadEventGeography(eventId: EventId, model: VenueModel): Promise<GeographyLoadResult> {
  const url = `${import.meta.env.BASE_URL}events/${encodeURIComponent(eventId)}.geo.json`;
  try {
    const res = await window.fetch(url);
    if (res.status === 404) {
      return { geo: null, geography: null, mapFit: null, note: null };
    }
    if (!res.ok) {
      return { geo: null, geography: null, mapFit: null, note: `Optional coordinates file returned HTTP ${res.status}. Continuing in QR/manual mode.` };
    }
    const contentType = res.headers.get('content-type') ?? '';
    // Vite preview falls back unknown paths to index.html with 200 OK.
    if (contentType.includes('text/html')) {
      return { geo: null, geography: null, mapFit: null, note: null };
    }
    const text = await res.text();
    if (text.length > LIMITS.documentBytes) {
      return { geo: null, geography: null, mapFit: null, note: 'Optional coordinates file exceeded 2 MB; ignored.' };
    }
    const parsed = parseGeography(text);
    if (!parsed.ok) {
      return {
        geo: null,
        geography: null,
        mapFit: null,
        note: `Coordinates file could not be used: ${parsed.issues[0]?.message ?? 'invalid format'}. Continuing in QR/manual mode.`,
      };
    }
    const builtGeo = buildGeoModel(model, parsed.document);
    if (!builtGeo.ok) {
      return {
        geo: null,
        geography: parsed.document,
        mapFit: null,
        note: `Coordinates incomplete (${builtGeo.issues[0]?.message ?? 'validation failed'}). Continuing in QR/manual mode.`,
      };
    }
    return {
      geo: builtGeo.value,
      geography: parsed.document,
      mapFit: fitMap(builtGeo.value),
      note: null,
    };
  } catch {
    return { geo: null, geography: null, mapFit: null, note: null };
  }
}

/** Approximate SVG diagram pixels per metre from a fitted transform, or null if not to scale. */
export function pixelsPerMetreFromFit(mapFit: MapFit | null): number | null {
  if (!mapFit || mapFit.status !== 'fitted') return null;
  const { xEast, yEast, xNorth, yNorth } = mapFit.transform;
  const eastScale = Math.hypot(xEast, yEast);
  const northScale = Math.hypot(xNorth, yNorth);
  const avg = (eastScale + northScale) / 2;
  return Number.isFinite(avg) && avg > 0 ? avg : null;
}

/** Maps a synthetic local offset (metres east/north from gate) for the Pacific test fixture. */
export function offsetGeoPoint(
  baseLat: number,
  baseLng: number,
  eastMetres: number,
  northMetres: number,
): { readonly latitude: number; readonly longitude: number } {
  const latPerMetre = 1 / 111_132;
  const lngPerMetre = 1 / (111_320 * Math.cos((baseLat * Math.PI) / 180));
  return {
    latitude: baseLat + northMetres * latPerMetre,
    longitude: baseLng + eastMetres * lngPerMetre,
  };
}
