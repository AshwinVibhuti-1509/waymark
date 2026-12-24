import type {
  DestinationId,
  Metres,
  NetworkPlace,
  NodeId,
  PositionFix,
  PositionMatch,
  RouteFailureReason,
  RouteFromPosition,
  RoutingConstraints,
  UnreliableFix,
} from '../../contracts';
import { distanceBetween, projectOnto } from '../geography/projection';
import type { GeoModel } from '../geography';
import type { VenueModel } from '../graph';
import { findRoute } from '../routing';

/** A coarser fix covers several paths of a campus, so it cannot choose between them. */
const MAX_ACCURACY: Metres = 30;
/** Phones claim more than they can deliver near buildings. */
const MIN_ACCURACY: Metres = 5;
const PATH_HALF_WIDTH: Metres = 3;
const MAX_AGE_MS = 15_000;
/** Arrival is stated only if the visitor is this close even when the fix is off by its whole accuracy. */
export const ARRIVAL_RADIUS: Metres = 20;
const CLOCK_TOLERANCE_MS = 5_000;

export function unreliable({ position, accuracy, takenAt }: PositionFix, now: number): UnreliableFix | null {
  const valid =
    Math.abs(position.latitude) <= 90 &&
    Math.abs(position.longitude) <= 180 &&
    accuracy >= 0 &&
    takenAt <= now + CLOCK_TOLERANCE_MS;
  // Written so that NaN fails too.
  if (!valid) return { code: 'invalid' };
  if (now - takenAt > MAX_AGE_MS) return { code: 'stale' };
  if (accuracy > MAX_ACCURACY) return { code: 'inaccurate' };
  return null;
}

export function claimedAccuracy(fix: PositionFix): Metres {
  return Math.max(fix.accuracy, MIN_ACCURACY);
}

/** How far a visitor on a path may appear from it, given both the fix and the survey. */
export function plausibleOffset(fix: PositionFix, surveyAccuracy: Metres): Metres {
  return Math.hypot(claimedAccuracy(fix), surveyAccuracy) + PATH_HALF_WIDTH;
}

/**
 * The one place on the network where the visitor can be, or the reason there is none.
 * Never picks between places that fit equally: semantics in docs/NAVIGATION.md, section 4.
 */
export function matchPosition(geo: GeoModel, fix: PositionFix, now: number): PositionMatch {
  const problem = unreliable(fix, now);
  if (problem) return { status: 'rejected', reason: problem };

  const point = geo.projection.toLocal(fix.position);
  // Closed paths count: a visitor may well be standing on one.
  const near = [...geo.edges.values()]
    .map(({ edge, line, accuracy }) => ({ edge, ...projectOnto(line, point), radius: plausibleOffset(fix, accuracy) }))
    .filter(({ offset, radius }) => offset <= radius)
    .sort((a, b) => a.offset - b.offset || (a.edge.id < b.edge.id ? -1 : 1));
  if (near.length === 0) return { status: 'rejected', reason: { code: 'off-network' } };

  const expiresAt = fix.takenAt + MAX_AGE_MS + 1;
  const at = (nodeId: NodeId): PositionMatch => {
    const offset = distanceTo(nodeId);
    const place: NetworkPlace = { kind: 'node', nodeId, within: offset + claimedAccuracy(fix) };
    return { status: 'matched', place, offset, expiresAt };
  };
  const distanceTo = (nodeId: NodeId) => distanceBetween(geo.nodes.get(nodeId)!, point);
  const byDistance = (a: NodeId, b: NodeId) => distanceTo(a) - distanceTo(b) || (a < b ? -1 : 1);

  const [closest, ...others] = near;
  if (others.length === 0) {
    const { edge, fraction, offset } = closest!;
    if (fraction === 0) return at(edge.from);
    if (fraction === 1) return at(edge.to);
    return { status: 'matched', place: { kind: 'edge', edgeId: edge.id, fraction }, offset, expiresAt };
  }

  // Several paths fit, which is unambiguous only at the junction where they all meet.
  const radius = Math.min(...near.map((candidate) => candidate.radius));
  const [junction] = [closest!.edge.from, closest!.edge.to]
    .filter((nodeId) => near.every(({ edge }) => edge.from === nodeId || edge.to === nodeId))
    .filter((nodeId) => distanceTo(nodeId) <= radius)
    .sort(byDistance);
  if (junction !== undefined) return at(junction);
  const nodeIds = [...new Set(near.flatMap(({ edge }) => [edge.from, edge.to]))].sort(byDistance);
  return { status: 'rejected', reason: { code: 'ambiguous', nodeIds } };
}

/**
 * The cheapest route from a matched place. It begins at the end of the visitor's path and
 * leaves the way there to the caller; `findWalkFrom` includes it and should be preferred.
 */
export function findRouteFrom(
  model: VenueModel,
  place: NetworkPlace,
  destinationId: DestinationId,
  constraints: RoutingConstraints,
): RouteFromPosition {
  const from = (nodeId: NodeId) => findRoute(model, { origin: { kind: 'node', nodeId }, destinationId, constraints });
  if (place.kind === 'node') {
    const route = from(place.nodeId);
    return route.status === 'failed' ? { status: 'failed', reason: route.reason } : { status: 'found', lead: null, route };
  }

  const edge = model.edges.get(place.edgeId)!;
  const destination = model.destinations.get(destinationId);
  const blocked: RouteFailureReason | null = !destination
    ? { code: 'unknown-destination' }
    : !destination.enabled
      ? { code: 'destination-disabled' }
      : edge.availability.status === 'closed'
        ? { code: 'unreachable', closedEdgeIds: [edge.id] }
        : constraints.profile === 'step-free' && edge.stepFree.status !== 'confirmed'
          ? {
              code: 'no-confirmed-step-free-route',
              unverifiedEdgeIds: edge.stepFree.status === 'unknown' ? [edge.id] : [],
            }
          : null;
  if (blocked) return { status: 'failed', reason: blocked };

  const ends = [{ nodeId: edge.to, left: 1 - place.fraction }];
  if (edge.direction === 'both') ends.push({ nodeId: edge.from, left: place.fraction });
  let best: { total: number; found: RouteFromPosition & { status: 'found' } } | null = null;
  let failure: RouteFailureReason | null = null;
  for (const { nodeId, left } of ends) {
    const route = from(nodeId);
    if (route.status === 'failed') {
      failure ??= route.reason;
      continue;
    }
    const total = left * edge.cost + (route.status === 'found' ? route.totalCost : 0);
    if (best && best.total <= total) continue;
    const text = `Follow the path you are on towards ${model.nodes.get(nodeId)!.name}.`;
    best = { total, found: { status: 'found', lead: { edgeId: edge.id, toNodeId: nodeId, text }, route } };
  }
  return best?.found ?? { status: 'failed', reason: failure! };
}

export interface StartOption {
  readonly nodeId: NodeId;
  readonly name: string;
}

/**
 * Places to choose from when the position is unknown: the given ones first, in their
 * order, then every checkpoint and entrance by name. Needs no coordinates.
 */
export function startOptions(model: VenueModel, likely: readonly NodeId[] = []): readonly StartOption[] {
  const known = [
    ...[...model.checkpoints.values()].map((checkpoint) => checkpoint.nodeId),
    ...[...model.nodes.values()].filter((node) => node.kind === 'entrance').map((node) => node.id),
  ];
  const option = (nodeId: NodeId): StartOption => ({ nodeId, name: model.nodes.get(nodeId)!.name });
  const others = [...new Set(known)]
    .filter((nodeId) => !likely.includes(nodeId))
    .map(option)
    .sort((a, b) => (a.name !== b.name ? (a.name < b.name ? -1 : 1) : a.nodeId < b.nodeId ? -1 : 1));
  return [...likely.map(option), ...others];
}
