import { readFileSync } from 'node:fs';
import { asId, type EdgeId, type EventConfig, type EventId, type GeographyDocument } from '../../src/contracts';
import { buildGeoModel, buildVenueModel, importCampus, projectionAt, type CampusDetails, type GeoModel } from '../../src/core';

/* The invented campus of the folder next to this file, for tests. It lies in the open Pacific. */

export const details: CampusDetails = {
  id: asId<EventId>('synthetic-campus'),
  name: 'Synthetic Campus',
  timeZone: 'UTC',
  startsAt: '2027-01-01T09:00:00Z',
  endsAt: '2027-01-01T18:00:00Z',
  origin: { kind: 'demonstration', notice: 'Invented campus for testing.' },
};

export const readTables = (folder: 'synthetic' | 'template' | 'rvce' | 'rvce-confirmed') => ({
  places: readFileSync(`examples/campus/${folder}/places.csv`, 'utf8'),
  connections: readFileSync(`examples/campus/${folder}/connections.csv`, 'utf8'),
});

export function syntheticCampus() {
  const imported = importCampus(readTables('synthetic'), details);
  if (!imported.ok) throw new Error(JSON.stringify(imported.issues));
  const { event, geography } = imported;
  return { imported, event, geography: geography!, geo: locate(event, geography!) };
}

/** The synthetic coordinates with one connection taking a different course, in metres from the gate. */
export function rerouted(geography: GeographyDocument, edgeId: string, east: number, north: number): GeographyDocument {
  const bends = [projectionAt({ latitude: 10, longitude: -140 }).toGeo({ east, north })];
  return {
    ...geography,
    edges: [...geography.edges.filter((course) => course.edgeId !== edgeId), { edgeId: asId<EdgeId>(edgeId), bends }],
  };
}

export function locate(event: EventConfig, geography: GeographyDocument): GeoModel {
  const venue = buildVenueModel(event);
  if (!venue.ok) throw new Error(JSON.stringify(venue.issues));
  const built = buildGeoModel(venue.value, geography);
  if (!built.ok) throw new Error(JSON.stringify(built.issues));
  return built.value;
}
