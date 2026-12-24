import type { ProjectDocument, RouteFailureReason } from '../../src/contracts';
import {
  buildGeoModel,
  buildVenueModel,
  checkCoverage,
  compileSignage,
  explainRouteFailure,
  importCampus,
  serializeDocument,
  type CampusDetails,
} from '../../src/core';

export interface Conversion {
  /** File name and content. Empty if something must be corrected first. */
  readonly files: readonly (readonly [name: string, content: string])[];
}

/** Turns a filled-in folder into a project for Studio, and says what is missing. */
export function convertCampus(
  tables: Parameters<typeof importCampus>[0],
  details: CampusDetails,
  print: (line: string) => void,
): Conversion {
  if (!details.startsAt || !details.endsAt) {
    print('details.json: fill in startsAt and endsAt, e.g. "2027-02-12T09:00:00+05:30".');
    return { files: [] };
  }
  const imported = importCampus(tables, details);
  if (!imported.ok) {
    print('Correct these first:');
    for (const { path, message } of imported.issues) print(`  ${where(path)}: ${message}`);
    return { files: [] };
  }

  const { event, geography, omitted, costBasis } = imported;
  print(`${event.venue.nodes.length} places, ${event.venue.edges.length} connections, ${event.checkpoints.length} QR codes.`);
  for (const { table, id, reason } of omitted) print(`  left out of ${table}: ${id} (${reason})`);
  for (const { message } of imported.issues) print(`  note: ${message}`);
  if (event.venue.edges.length === 0) {
    print('No verified connection yet, so there is nothing to navigate. No file written.');
    return { files: [] };
  }
  if (costBasis === 'estimated') print('Some lengths are rough. They choose routes and are never shown.');
  if (costBasis === 'drawn') print('No lengths given: the route that is shortest on the map comes first. That is not a measured distance.');
  if (costBasis === 'equal') print('No lengths given: the route with the fewest connections counts as shortest.');
  const unknown = event.venue.edges.filter((edge) => edge.stepFree.status === 'unknown').length;
  if (unknown > 0) print(`${unknown} connections have unknown step-free access. Step-free routes avoid them.`);

  const built = buildVenueModel(event);
  if (!built.ok) throw new Error('importCampus returned an invalid event');
  const plan = {
    checkpointIds: event.checkpoints.map((checkpoint) => checkpoint.id),
    destinationIds: event.destinations.map((destination) => destination.id),
    profiles: ['standard', 'step-free'] as const,
    overrides: [],
  };
  const signs = compileSignage(built.value, plan);
  const { arrivedCount, walks } = checkCoverage(built.value, signs, plan);
  print(`${signs.faces.length} signs. ${arrivedCount} of ${walks.length} journeys from QR codes arrive.`);
  const nameOf = new Map(event.destinations.map((destination) => [destination.id, destination.name]));
  const failures = new Map<string, RouteFailureReason>();
  for (const { destinationId, profile, reason } of signs.unsigned) failures.set(`${nameOf.get(destinationId)}, ${profile}`, reason);
  for (const [journey, reason] of failures) print(`  ${journey}: ${explainRouteFailure(built.value, reason)}`);

  const project: ProjectDocument = {
    format: 'waymark.project',
    schemaVersion: 1,
    event,
    plan,
    installed: null,
    publication: { status: 'unpublished' },
    teams: [],
  };
  const files: [string, string][] = [[`${event.id}.project.json`, serializeDocument(project)]];
  const geo = geography && buildGeoModel(built.value, geography);
  if (geography && geo?.ok) {
    files.push([`${event.id}.geo.json`, serializeDocument(geography)]);
    print('All outdoor places have verified coordinates: positioning is possible.');
  } else {
    print('Positioning stays off. QR codes and choosing a place work.');
    if (geo && !geo.ok) for (const { message } of geo.issues) print(`  ${message}`);
  }
  return { files };
}

function where(path: readonly (string | number)[]): string {
  const [table, line, column] = path;
  if (table !== 'places' && table !== 'connections') return path.join('.');
  return `${table}.csv, line ${line}${column === undefined ? '' : `, ${column}`}`;
}
