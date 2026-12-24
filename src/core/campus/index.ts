import {
  asId,
  LIMITS,
  type BuildingId,
  type Checkpoint,
  type CheckpointId,
  type DataOrigin,
  type Destination,
  type DestinationCategory,
  type DestinationId,
  type DiagramPoint,
  type EdgeAvailability,
  type EdgeId,
  type EdgeKind,
  type EventConfig,
  type EventId,
  type FloorId,
  type GeographyDocument,
  type GeoPoint,
  type IsoDateTime,
  type NavigationEdge,
  type NavigationNode,
  type NodeCoordinates,
  type NodeId,
  type StepFreeStatus,
  type ValidationIssue,
} from '../../contracts';
import { projectionAt } from '../geography';
import { validateEvent } from '../validation';
import { geographySchema, shapeIssues } from '../validation/schema';
import { parseCsv } from './csv';

/*
 * Turns the two tables of examples/campus/ into an event and its coordinates. Outdoor
 * paths on one level only. What the author did not verify is left out and listed, and
 * nothing is filled in: see docs/NAVIGATION.md, section 6.
 */

export interface CampusDetails {
  readonly id: EventId;
  readonly name: string;
  readonly description?: string;
  readonly timeZone: string;
  readonly startsAt: IsoDateTime;
  readonly endsAt: IsoDateTime;
  readonly origin: DataOrigin;
  /**
   * How to choose routes if no connection has a length. 'equal' (the default): fewest
   * connections. 'drawn': shortest on the map, for a sketch whose proportions can be trusted.
   * Either way no distance is stated.
   */
  readonly unmeasured?: 'equal' | 'drawn';
}

export interface OmittedRow {
  readonly table: 'places' | 'connections';
  readonly id: string;
  readonly reason:
    | 'visitor-access-not-stated'
    | 'not-for-visitors'
    | 'not-verified'
    /** One of its ends was left out. */
    | 'place-omitted';
}

export type CampusImport =
  | {
      readonly ok: true;
      readonly event: EventConfig;
      /** null if no place has coordinates. */
      readonly geography: GeographyDocument | null;
      readonly omitted: readonly OmittedRow[];
      /**
       * What "shortest" means here. 'measured': metres. 'estimated': partly the author's
       * rough lengths. 'equal' or 'drawn': no lengths at all, see `CampusDetails.unmeasured`.
       */
      readonly costBasis: 'measured' | 'estimated' | 'equal' | 'drawn';
      /** Warnings only. */
      readonly issues: readonly ValidationIssue[];
    }
  | { readonly ok: false; readonly issues: readonly ValidationIssue[] };

export const PLACE_COLUMNS = [
  'id', 'kind', 'name', 'building', 'visitor_access', 'category', 'map_x', 'map_y',
  'latitude', 'longitude', 'accuracy_m', 'coordinates_basis', 'landmark', 'qr', 'qr_facing', 'notes',
] as const;

export const CONNECTION_COLUMNS = [
  'id', 'from', 'to', 'kind', 'direction', 'verified_basis', 'distance_m', 'rough_length_m',
  'status', 'status_reason', 'step_free', 'step_free_basis', 'bends', 'notes',
] as const;

const PLACE_KINDS = ['entrance', 'junction', 'waypoint'] as const;
const PATH_KINDS = ['outdoor-path', 'ramp', 'stairs', 'corridor', 'doorway'] as const satisfies readonly EdgeKind[];
const CATEGORIES = [
  'registration', 'stage', 'workspace', 'workshop', 'mentoring', 'food', 'help', 'facilities', 'exit', 'other',
] as const satisfies readonly DestinationCategory[];
const GROUND = asId<FloorId>('ground');

/** What a number may be. Every number read from a table names one, so that none goes unchecked. */
interface Range {
  readonly allows: (value: number) => boolean;
  readonly text: string;
}

const between = (min: number, max: number): Range => ({
  allows: (value) => value >= min && value <= max,
  text: `from ${min} to ${max}`,
});
const LENGTH: Range = {
  allows: (value) => value > 0 && value <= LIMITS.measurement,
  text: `more than 0 and at most ${LIMITS.measurement}`,
};
const MAP_POSITION = between(-LIMITS.coordinate, LIMITS.coordinate);
const LATITUDE = between(-90, 90);
const LONGITUDE = between(-180, 180);
const HEADING: Range = { allows: (value) => value >= 0 && value < 360, text: 'at least 0 and less than 360' };

export function importCampus(
  tables: {
    readonly places: string;
    readonly connections: string;
    /** Bends on the map by connection id, from `from` to `to`, for connections that are not straight. */
    readonly courses?: Readonly<Record<string, readonly DiagramPoint[]>>;
  },
  details: CampusDetails,
): CampusImport {
  const issues: ValidationIssue[] = [];
  const places = readTable('places', tables.places, PLACE_COLUMNS, issues);
  const connections = readTable('connections', tables.connections, CONNECTION_COLUMNS, issues);
  if (issues.length > 0) return { ok: false, issues };

  const omitted: OmittedRow[] = [];
  const kept: { row: Row<(typeof PLACE_COLUMNS)[number]>; id: string; at: GeoPoint | null }[] = [];
  const known = new Set<string>();
  for (const row of places) {
    const id = row.required('id');
    if (known.has(id)) row.problem('id', `"${id}" is used more than once.`);
    known.add(id);
    // Silence is not permission: a prefilled row counts only once its author has stated access.
    const access = row.text('visitor_access') === '' ? null : row.choice('visitor_access', ['yes', 'no']);
    if (access !== 'yes') {
      omitted.push({ table: 'places', id, reason: access === 'no' ? 'not-for-visitors' : 'visitor-access-not-stated' });
      continue;
    }
    const latitude = row.number('latitude', LATITUDE);
    const longitude = row.number('longitude', LONGITUDE);
    if ((row.text('latitude') === '') !== (row.text('longitude') === '')) row.problem('latitude', 'Give both latitude and longitude, or neither.');
    kept.push({ row, id, at: latitude === null || longitude === null ? null : { latitude, longitude } });
  }
  const keptIds = new Set(kept.map(({ id }) => id));

  const buildings = new Map<string, string>();
  const entrances = new Map<string, number>();
  for (const { row } of kept) {
    const name = row.text('building');
    if (!name) continue;
    const id = slug(name);
    const other = buildings.get(id);
    if (other !== undefined && other !== name) row.problem('building', `"${name}" is also written "${other}". Use one spelling.`);
    buildings.set(id, name);
    if (row.text('kind') === 'entrance') entrances.set(name, (entrances.get(name) ?? 0) + 1);
  }

  // Without a sketch, a plan with north up and one unit per metre can be drawn from coordinates.
  const drawn = kept.filter(({ row }) => row.text('map_x') !== '' || row.text('map_y') !== '');
  const canDerive = drawn.length === 0 && kept.length > 0 && kept.every(({ row, at }) => at && row.text('coordinates_basis') !== '');
  const plan = canDerive ? projectionAt(kept[0]!.at!) : null;

  const nodes: NavigationNode[] = [];
  const destinations: Destination[] = [];
  const checkpoints: Checkpoint[] = [];
  const coordinates: NodeCoordinates[] = [];
  for (const { row, id, at } of kept) {
    const kind = row.choice('kind', PLACE_KINDS);
    const building = row.text('building');
    const ownName = row.required('name');
    const name = building ? `${building}, ${ownName}` : ownName;
    const landmark = row.text('landmark');
    const nodeId = asId<NodeId>(id);
    const local = plan && at ? plan.toLocal(at) : null;
    const position = local
      ? { x: Math.round(local.east * 10) / 10, y: Math.round(-local.north * 10) / 10 }
      : { x: row.requiredNumber('map_x', MAP_POSITION), y: row.requiredNumber('map_y', MAP_POSITION) };
    nodes.push({ id: nodeId, floorId: GROUND, kind, name, position, ...(landmark && { landmark }) });

    if (kind === 'entrance') {
      destinations.push({
        id: asId<DestinationId>(`to-${id}`),
        nodeId,
        name: building && entrances.get(building) === 1 ? building : name,
        category: row.choice('category', CATEGORIES, 'other'),
        enabled: true,
      });
    }
    if (row.choice('qr', ['yes', 'no'], 'no') === 'yes') {
      checkpoints.push({ id: asId<CheckpointId>(`at-${id}`), nodeId, name, facing: row.number('qr_facing', HEADING) });
    }
    if (at) {
      const basis = row.text('coordinates_basis');
      coordinates.push({
        nodeId,
        position: at,
        accuracy: row.requiredNumber('accuracy_m', LENGTH),
        verification: basis ? { status: 'verified', basis } : { status: 'unverified' },
      });
    }
  }

  const used: Row<(typeof CONNECTION_COLUMNS)[number]>[] = [];
  for (const row of connections) {
    const id = row.required('id');
    const ends = [row.required('from'), row.required('to')];
    const missing = ends.find((end) => !known.has(end));
    if (missing !== undefined) row.problem('from', `There is no place "${missing}".`);
    else if (ends.some((end) => !keptIds.has(end))) omitted.push({ table: 'connections', id, reason: 'place-omitted' });
    else if (!row.text('verified_basis')) omitted.push({ table: 'connections', id, reason: 'not-verified' });
    else used.push(row);
  }

  // Checked as written: rounding below turns everything under 1.5 into 1.
  const lengths = used.map((row) => ({
    row,
    measured: row.number('distance_m', LENGTH),
    rough: row.number('rough_length_m', LENGTH),
  }));
  const without = lengths.filter(({ row }) => row.text('distance_m') === '' && row.text('rough_length_m') === '');
  const unmeasured = details.unmeasured ?? 'equal';
  const costBasis =
    without.length === lengths.length ? unmeasured : lengths.every(({ measured }) => measured !== null) ? 'measured' : 'estimated';
  if (without.length < lengths.length) {
    // A default would silently make these connections look short or long.
    for (const { row } of without) row.problem('rough_length_m', 'Other connections have a length, so give a measured or rough one here too.');
  }

  const courses: { edgeId: EdgeId; bends: readonly GeoPoint[] }[] = [];
  const rowIds = new Set(connections.map((row) => row.text('id')));
  for (const id of Object.keys(tables.courses ?? {})) {
    if (!rowIds.has(id)) issues.push(tableIssue('courses', 1, id, `There is no connection "${id}".`));
  }
  const drawnAt = new Map(nodes.map((node) => [node.id, node.position]));
  const drawnLength = (row: Row<(typeof CONNECTION_COLUMNS)[number]>): number => {
    const [from, to] = [row.text('from'), row.text('to')].map((id) => drawnAt.get(asId<NodeId>(id))!);
    const line = [from!, ...(tables.courses?.[row.text('id')] ?? []), to!];
    return line.slice(1).reduce((sum, end, i) => sum + Math.hypot(end.x - line[i]!.x, end.y - line[i]!.y), 0);
  };
  const edges = lengths.map(({ row, measured, rough }): NavigationEdge => {
    const id = asId<EdgeId>(row.required('id'));
    const bends = readBends(row);
    if (bends.length > 0) courses.push({ edgeId: id, bends });
    const drawnBends = tables.courses?.[id] ?? [];
    return {
      id,
      from: asId<NodeId>(row.required('from')),
      to: asId<NodeId>(row.required('to')),
      direction: row.choice('direction', ['both', 'forward']),
      kind: row.choice('kind', PATH_KINDS),
      cost: Math.max(1, Math.round(measured ?? rough ?? (unmeasured === 'drawn' ? drawnLength(row) : 1))),
      availability: readAvailability(row),
      stepFree: readStepFree(row),
      ...(drawnBends.length > 0 && { bends: drawnBends }),
      ...(measured !== null && { distance: measured }),
    };
  });
  if (issues.length > 0) return { ok: false, issues };

  const event: EventConfig = {
    schemaVersion: 1,
    id: details.id,
    name: details.name,
    ...(details.description && { description: details.description }),
    timeZone: details.timeZone,
    startsAt: details.startsAt,
    endsAt: details.endsAt,
    origin: details.origin,
    venue: {
      schemaVersion: 1,
      name: details.name,
      buildings: [...buildings].map(([id, name]) => ({ id: asId<BuildingId>(id), name })),
      floors: [{ id: GROUND, buildingId: null, level: 0, label: 'Campus' }],
      spaces: [],
      nodes,
      edges,
    },
    destinations,
    activities: [],
    checkpoints,
    notices: [],
  };
  const geography: GeographyDocument | null =
    coordinates.length === 0
      ? null
      : {
          format: 'waymark.geography',
          schemaVersion: 1,
          eventId: details.id,
          origin: details.origin,
          nodes: coordinates,
          edges: courses,
        };
  const found = [...validateEvent(event), ...(geography ? shapeIssues(geographySchema, geography, ['geography']) : [])];
  const errors = found.filter((issue) => issue.severity === 'error');
  return errors.length > 0 ? { ok: false, issues: errors } : { ok: true, event, geography, omitted, costBasis, issues: found };
}

/** One line of a table. Problems are collected, and a harmless value returned, so that one run reports them all. */
class Row<Column extends string> {
  readonly #table: string;
  readonly #line: number;
  readonly #values: ReadonlyMap<string, string>;
  readonly #issues: ValidationIssue[];

  constructor(table: string, line: number, values: ReadonlyMap<string, string>, issues: ValidationIssue[]) {
    this.#table = table;
    this.#line = line;
    this.#values = values;
    this.#issues = issues;
  }

  problem(column: Column, message: string): void {
    this.#issues.push(tableIssue(this.#table, this.#line, column, message));
  }

  text(column: Column): string {
    return this.#values.get(column)!;
  }

  required(column: Column): string {
    const value = this.text(column);
    if (value === '') this.problem(column, `Fill in "${column}".`);
    return value;
  }

  /** null if the cell is empty. A bad value is a problem, never the same as an empty cell. */
  number(column: Column, range: Range): number | null {
    const value = this.text(column);
    if (value === '') return null;
    const number = readNumber(value);
    if (number === null) this.problem(column, `"${excerpt(value)}" is not a plain number.`);
    else if (!range.allows(number)) this.problem(column, `"${column}" must be ${range.text}, not ${excerpt(value)}.`);
    else return number;
    return null;
  }

  requiredNumber(column: Column, range: Range): number {
    if (this.required(column) === '') return 0;
    return this.number(column, range) ?? 0;
  }

  choice<T extends string>(column: Column, allowed: readonly T[], blank?: T): T {
    const value = this.text(column).toLowerCase();
    const match = value === '' ? blank : allowed.find((option) => option === value);
    if (match !== undefined) return match;
    this.problem(column, `"${column}" must be one of: ${allowed.join(', ')}.`);
    return allowed[0]!;
  }
}

function readTable<Column extends string>(
  table: 'places' | 'connections',
  text: string,
  columns: readonly Column[],
  issues: ValidationIssue[],
): readonly Row<Column>[] {
  const fail = (line: number, message: string) => void issues.push(tableIssue(table, line, null, message));
  if (text.length > LIMITS.documentBytes) {
    fail(1, 'The file is larger than 2 MB.');
    return [];
  }
  const parsed = parseCsv(text);
  if (!parsed) {
    fail(1, 'A quotation mark is never closed.');
    return [];
  }
  const header = (parsed[0] ?? []).map((name) => name.trim().toLowerCase());
  const missing = columns.filter((column) => !header.includes(column));
  const unknown = header.filter((name) => !columns.some((column) => column === name));
  if (missing.length > 0) fail(1, `Missing columns: ${missing.join(', ')}. Save the sheet as comma-separated CSV.`);
  if (unknown.length > 0) fail(1, `Unknown columns: ${unknown.join(', ')}.`);
  if (new Set(header).size !== header.length) fail(1, 'A column appears twice.');
  if (issues.length > 0) return [];

  const rows: Row<Column>[] = [];
  parsed.slice(1).forEach((values, i) => {
    const line = i + 2;
    if (values.every((value) => value.trim() === '')) return;
    if (values.length !== header.length) return fail(line, `This row has ${values.length} values instead of ${header.length}.`);
    rows.push(new Row(table, line, new Map(header.map((name, k) => [name, values[k]!.trim()])), issues));
  });
  if (rows.length === 0 && table === 'places') fail(1, 'The table is empty.');
  return rows;
}

/** `line` counts as a spreadsheet does, with the header on line 1. */
function tableIssue(table: string, line: number, column: string | null, message: string): ValidationIssue {
  const path = column === null ? [table, line] : [table, line, column];
  return { code: 'invalid-shape', severity: 'error', path, message };
}

function readAvailability(row: Row<(typeof CONNECTION_COLUMNS)[number]>): EdgeAvailability {
  if (row.choice('status', ['open', 'closed']) === 'open') return { status: 'open' };
  const reason = row.text('status_reason');
  return reason ? { status: 'closed', reason } : { status: 'closed' };
}

function readStepFree(row: Row<(typeof CONNECTION_COLUMNS)[number]>): StepFreeStatus {
  const status = row.choice('step_free', ['confirmed', 'not-step-free', 'unknown'], 'unknown');
  if (status === 'confirmed') return { status, basis: row.required('step_free_basis') };
  if (status === 'unknown') return { status };
  const reason = row.text('step_free_basis');
  return reason ? { status, reason } : { status };
}

/** "latitude longitude; latitude longitude", from `from` to `to`. */
function readBends(row: Row<(typeof CONNECTION_COLUMNS)[number]>): readonly GeoPoint[] {
  const value = row.text('bends');
  if (value === '') return [];
  return value.split(';').map((pair) => {
    const [latitude, longitude, ...rest] = pair.trim().split(/ +/).map(readNumber);
    if (latitude == null || longitude == null || rest.length > 0) {
      row.problem('bends', 'Write bends as "latitude longitude; latitude longitude".');
      return { latitude: 0, longitude: 0 };
    }
    if (!LATITUDE.allows(latitude) || !LONGITUDE.allows(longitude)) {
      row.problem('bends', `Latitude must be ${LATITUDE.text} and longitude ${LONGITUDE.text}.`);
    }
    return { latitude, longitude };
  });
}

/** Digits with an optional sign and decimal point: no units, exponents, "NaN" or "Infinity". */
function readNumber(text: string): number | null {
  // Adding 0 turns -0 into 0. A number too long to represent becomes Infinity, which no range allows.
  return /^-?\d+(\.\d+)?$/.test(text) ? Number(text) + 0 : null;
}

function excerpt(value: string): string {
  return value.length > 20 ? `${value.slice(0, 20)}…` : value;
}

function slug(name: string): string {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'building';
}
