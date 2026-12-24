import type {
  EdgeId,
  GeographyDocument,
  GeoPoint,
  Metres,
  NavigationEdge,
  NodeId,
  Result,
  ValidationCode,
  ValidationIssue,
} from '../../contracts';
import type { VenueModel } from '../graph';
import { geographySchema, shapeIssues } from '../validation/schema';
import { distanceBetween, projectionAt, type LocalPoint, type Projection } from './projection';

declare const located: unique symbol;

/** An outdoor connection in metres. */
export interface LocatedEdge {
  readonly edge: NavigationEdge;
  /** From the edge's `from` to its `to`. */
  readonly line: readonly LocalPoint[];
  /** Survey uncertainty of the worse end. */
  readonly accuracy: Metres;
}

/**
 * A venue whose whole outdoor network has verified coordinates. Position functions take
 * this type, so a venue without enough coordinates cannot reach them.
 */
export interface GeoModel {
  readonly [located]: true;
  readonly model: VenueModel;
  readonly projection: Projection;
  readonly nodes: ReadonlyMap<NodeId, LocalPoint>;
  readonly edges: ReadonlyMap<EdgeId, LocatedEdge>;
}

/** No campus is this large; swapped or mistyped numbers usually are. */
const MAX_EXTENT: Metres = 5_000;

/**
 * Outdoor connections are those between floors that belong to no building. All of them
 * need verified coordinates: a visitor on an unlocated path would otherwise be placed
 * on a located one nearby.
 */
export function buildGeoModel(model: VenueModel, geography: GeographyDocument): Result<GeoModel> {
  const malformed = shapeIssues(geographySchema, geography);
  if (malformed.length > 0) return { ok: false, issues: malformed };

  const issues: ValidationIssue[] = [];
  const report = (code: ValidationCode, path: ValidationIssue['path'], message: string) =>
    issues.push({ code, severity: 'error', path, message });

  if (geography.eventId !== model.event.id) {
    report('missing-reference', ['eventId'], `These coordinates belong to "${geography.eventId}", not to "${model.event.id}".`);
    return { ok: false, issues };
  }
  const seen = new Set<string>();
  geography.nodes.forEach(({ nodeId }, i) => {
    if (seen.has(nodeId)) report('duplicate-id', ['nodes', i, 'nodeId'], `"${nodeId}" has coordinates more than once.`);
    if (!model.nodes.has(nodeId)) report('missing-reference', ['nodes', i, 'nodeId'], `There is no node "${nodeId}".`);
    seen.add(nodeId);
  });
  seen.clear();
  geography.edges.forEach(({ edgeId }, i) => {
    if (seen.has(edgeId)) report('duplicate-id', ['edges', i, 'edgeId'], `"${edgeId}" has a course more than once.`);
    const edge = model.edges.get(edgeId);
    if (!edge) report('missing-reference', ['edges', i, 'edgeId'], `There is no connection "${edgeId}".`);
    else if (!isOutdoor(model, edge)) report('missing-reference', ['edges', i, 'edgeId'], `"${edgeId}" is not outdoors.`);
    seen.add(edgeId);
  });

  const outdoor = [...model.edges.values()].filter((edge) => isOutdoor(model, edge));
  const verified = new Map(
    geography.nodes.filter((node) => node.verification.status === 'verified').map((node) => [node.nodeId, node]),
  );
  const needed = [...new Set(outdoor.flatMap((edge) => [edge.from, edge.to]))].sort();
  if (needed.length === 0) report('missing-coordinates', ['nodes'], 'The venue has no outdoor connections.');
  for (const nodeId of needed) {
    if (!verified.has(nodeId)) {
      report('missing-coordinates', ['nodes'], `"${model.nodes.get(nodeId)!.name}" (${nodeId}) has no verified coordinates.`);
    }
  }
  if (issues.length > 0) return { ok: false, issues };

  const projection = projectionAt(middle(needed.map((nodeId) => verified.get(nodeId)!.position)));
  const nodes = new Map(needed.map((nodeId) => [nodeId, projection.toLocal(verified.get(nodeId)!.position)]));
  const courses = new Map(geography.edges.map(({ edgeId, bends }) => [edgeId, bends]));
  const edges = new Map<EdgeId, LocatedEdge>();

  for (const edge of outdoor) {
    const from = nodes.get(edge.from)!;
    const to = nodes.get(edge.to)!;
    const line = [from, ...(courses.get(edge.id) ?? []).map((bend) => projection.toLocal(bend)), to];
    const accuracy = Math.max(verified.get(edge.from)!.accuracy, verified.get(edge.to)!.accuracy);
    edges.set(edge.id, { edge, line, accuracy });

    if (line.some((point) => Math.hypot(point.east, point.north) > MAX_EXTENT)) {
      report('implausible-coordinates', ['edges'], `"${edge.id}" is kilometres away from the rest. Check for swapped or mistyped numbers.`);
      continue;
    }
    // Nobody can walk less than the straight line. The slack allows for both ends being inexact.
    const apart = distanceBetween(from, to);
    if (edge.distance !== undefined && apart > edge.distance * 1.1 + 2 * accuracy) {
      report(
        'implausible-coordinates',
        ['edges'],
        `The ends of "${edge.id}" are ${Math.round(apart)} m apart, but its measured length is ${edge.distance} m.`,
      );
    }
  }
  if (issues.length > 0) return { ok: false, issues };
  const geo: Omit<GeoModel, typeof located> = { model, projection, nodes, edges };
  return { ok: true, value: geo as GeoModel };
}

export function isOutdoor(model: VenueModel, edge: NavigationEdge): boolean {
  const floors = [edge.from, edge.to].map((id) => model.floors.get(model.nodes.get(id)!.floorId)!);
  return floors.every((floor) => floor.buildingId === null) && floors[0]!.level === floors[1]!.level;
}

/** The median, so that one mistyped point is reported as the outlier rather than all others. */
function middle(points: readonly GeoPoint[]): GeoPoint {
  // Relative to the first point, so that a campus on the date line stays in one piece.
  const reference = projectionAt(points[0]!);
  const local = points.map((point) => reference.toLocal(point));
  const median = (values: number[]) => values.sort((a, b) => a - b)[values.length >> 1]!;
  return reference.toGeo({ east: median(local.map((p) => p.east)), north: median(local.map((p) => p.north)) });
}
