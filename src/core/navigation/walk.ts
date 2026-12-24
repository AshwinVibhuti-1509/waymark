import type {
  AlternativesFromPosition,
  DestinationId,
  MeasuredTotal,
  NavigationEdge,
  NetworkPlace,
  NodeId,
  PositionedRoute,
  RouteFailureReason,
  RouteFound,
  RoutingConstraints,
  WalkFromPosition,
} from '../../contracts';
import type { VenueModel } from '../graph';
import { findAlternatives, findRoute, type AlternativeOptions } from '../routing';
import { RoutePlanner } from '../routing/planner';
import { ARRIVAL_RADIUS } from './position';
import { startProgress } from './progress';

/**
 * The cheapest walk from a matched place, including the rest of the connection the visitor
 * stands on. Semantics: docs/NAVIGATION.md, section 4.
 */
export function findWalkFrom(
  model: VenueModel,
  place: NetworkPlace,
  destinationId: DestinationId,
  constraints: RoutingConstraints,
): WalkFromPosition {
  const from = (nodeId: NodeId) => findRoute(model, { origin: { kind: 'node', nodeId }, destinationId, constraints });

  if (place.kind === 'node') {
    const route = from(place.nodeId);
    if (route.status === 'failed') return { status: 'failed', reason: route.reason };
    if (route.status === 'found') return { status: 'found', lead: null, route, progress: startProgress() };
    const { within = 0 } = place;
    return within > ARRIVAL_RADIUS
      ? { status: 'near-destination', nodeId: place.nodeId, within }
      : { status: 'already-there', nodeId: place.nodeId };
  }

  const edge = model.edges.get(place.edgeId)!;
  const blocked = whyBlocked(model, edge, destinationId, constraints);
  if (blocked) return { status: 'failed', reason: blocked };

  const ends = edge.direction === 'both' ? [edge.to, edge.from] : [edge.to];
  let best: { readonly total: number; readonly toNodeId: NodeId; readonly rest: RouteFound | null } | null = null;
  let failure: RouteFailureReason | null = null;
  for (const toNodeId of ends) {
    const rest = from(toNodeId);
    if (rest.status === 'failed') {
      failure ??= rest.reason;
      continue;
    }
    const found = rest.status === 'found' ? rest : null;
    const total = (1 - walked(edge, place.fraction, toNodeId)) * edge.cost + (found?.totalCost ?? 0);
    if (!best || total < best.total) best = { total, toNodeId, rest: found };
  }
  if (!best) return { status: 'failed', reason: failure! };

  const { toNodeId, rest } = best;
  const walk = joined(new RoutePlanner(model), edge, place.fraction, toNodeId, rest, destinationId, constraints);
  return { status: 'found', lead: { edgeId: edge.id, toNodeId, text: walk.route.steps[0]!.text }, ...walk };
}

/** `findAlternatives` for a visitor who may stand between two places. */
export function findAlternativesFrom(
  model: VenueModel,
  place: NetworkPlace,
  destinationId: DestinationId,
  constraints: RoutingConstraints,
  options?: AlternativeOptions,
): AlternativesFromPosition {
  const first = findWalkFrom(model, place, destinationId, constraints);
  if (first.status !== 'found') return first;
  const { lead, route, progress } = first;

  const nodeId = lead ? lead.toNodeId : route.nodeIds[0]!;
  const onward = findAlternatives(model, { origin: { kind: 'node', nodeId }, destinationId, constraints }, options);
  // The walk ends with the connection the visitor is on.
  if (onward.status !== 'found') return { status: 'found', routes: [{ route, progress }], complete: true };
  if (!lead || place.kind === 'node') {
    return { ...onward, routes: onward.routes.map((each) => ({ route: each, progress: startProgress() })) };
  }

  const edge = model.edges.get(lead.edgeId)!;
  const planner = new RoutePlanner(model);
  return {
    ...onward,
    routes: onward.routes
      // Reaching the end of a connection only to walk all of it back is no alternative.
      .filter((rest) => !rest.edgeIds.includes(edge.id))
      .map((rest) => joined(planner, edge, place.fraction, lead.toNodeId, rest, destinationId, constraints)),
  };
}

function whyBlocked(
  model: VenueModel,
  edge: NavigationEdge,
  destinationId: DestinationId,
  { profile }: RoutingConstraints,
): RouteFailureReason | null {
  const destination = model.destinations.get(destinationId);
  if (!destination) return { code: 'unknown-destination' };
  if (!destination.enabled) return { code: 'destination-disabled' };
  if (edge.availability.status === 'closed') return { code: 'unreachable', closedEdgeIds: [edge.id] };
  if (profile === 'step-free' && edge.stepFree.status !== 'confirmed') {
    const unverifiedEdgeIds = edge.stepFree.status === 'unknown' ? [edge.id] : [];
    return { code: 'no-confirmed-step-free-route', unverifiedEdgeIds };
  }
  return null;
}

/** The part of the connection behind a visitor who walks to `toNodeId`. */
function walked(edge: NavigationEdge, fraction: number, toNodeId: NodeId): number {
  return toNodeId === edge.to ? fraction : 1 - fraction;
}

/** Puts the visitor's own connection in front of the route from its end; `rest` is null if that end is the goal. */
function joined(
  planner: RoutePlanner,
  edge: NavigationEdge,
  fraction: number,
  toNodeId: NodeId,
  rest: RouteFound | null,
  destinationId: DestinationId,
  constraints: RoutingConstraints,
): PositionedRoute {
  const { model } = planner;
  const behind = toNodeId === edge.to ? edge.from : edge.to;
  const onward = (rest?.edgeIds ?? []).map((id, i) => ({ edge: model.edges.get(id)!, toNodeId: rest!.nodeIds[i + 1]! }));
  const query = { origin: { kind: 'node', nodeId: behind }, destinationId, constraints } as const;
  const whole = planner.describe(query, behind, [{ edge, toNodeId }, ...onward]);

  const done = walked(edge, fraction, toNodeId);
  const less = (total: MeasuredTotal<number>, length: number | undefined): MeasuredTotal<number> =>
    total.status === 'measured' ? { status: 'measured', value: total.value - done * length! } : total;
  const text = `Follow the path you are on towards ${model.nodes.get(toNodeId)!.name}.`;
  return {
    route: {
      ...whole,
      distance: less(whole.distance, edge.distance),
      duration: less(whole.duration, edge.duration),
      steps: whole.steps.map((step, i) => (i === 0 ? { ...step, text } : step)),
    },
    progress: { ...startProgress(), fraction: done },
  };
}
