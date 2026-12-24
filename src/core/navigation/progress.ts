import type {
  Guidance,
  MeasuredTotal,
  Metres,
  NodeId,
  PositionFix,
  ProgressEvent,
  RouteFound,
  RouteProgress,
} from '../../contracts';
import { distanceBetween, projectOnto } from '../geography/projection';
import type { GeoModel } from '../geography';
import type { VenueModel } from '../graph';
import { ARRIVAL_RADIUS, claimedAccuracy, plausibleOffset, unreliable } from './position';

/** Beyond any plausible offset, so that noise at its edge is not taken for a wrong turn. */
const DEVIATION_MARGIN: Metres = 10;
/** One stray fix is common; this many in a row are not. */
const DEVIATIONS_TO_LEAVE = 3;

/** At the start of a route. Give the current time if the start was scanned or chosen, so that older fixes do not count. */
export function startProgress(now: number | null = null): RouteProgress {
  return { status: 'on-route', reason: null, leg: 0, fraction: 0, deviations: 0, offRouteNodeId: null, lastFixAt: now };
}

/**
 * The next state after one event. Pure: the caller holds the state, in memory only.
 * `geo` is null for a venue without coordinates; confirmed places work all the same.
 * Semantics: docs/NAVIGATION.md, section 5.
 */
export function updateProgress(
  geo: GeoModel | null,
  route: RouteFound,
  progress: RouteProgress,
  event: ProgressEvent,
): RouteProgress {
  if (progress.status === 'arrived') return progress;
  if (event.kind === 'confirmed-at') {
    const { nodeId, now } = event;
    const lastFixAt = now === undefined ? progress.lastFixAt : Math.max(now, progress.lastFixAt ?? now);
    return confirmAt(route, { ...progress, lastFixAt }, nodeId);
  }
  if (!geo) return progress;
  const { fix, now } = event;
  const uncertain = (reason: RouteProgress['reason']): RouteProgress => ({ ...progress, status: 'uncertain', reason });

  // Something newer is known already, so this reading says nothing, not even that it is stale.
  if (progress.lastFixAt !== null && fix.takenAt < progress.lastFixAt) return progress;
  // The last fix sent again after a while does become stale: that is how a lost signal shows.
  const problem = unreliable(fix, now);
  if (problem) return uncertain(problem.code);
  if (fix.takenAt === progress.lastFixAt) return progress;

  const legs = locate(geo, route, fix);
  const last = legs.length - 1;
  const plausible = legs.filter((leg) => leg !== null && leg.offset <= leg.radius) as LocatedLeg[];
  const indoors = !legs[progress.leg];

  if (plausible.length === 0) {
    // Without coordinates for this connection or the next, absence proves nothing.
    if (indoors || (progress.leg < last && !legs[progress.leg + 1])) return uncertain('indoors');
    const far = legs.every((leg) => !leg || leg.offset > leg.radius + DEVIATION_MARGIN);
    const deviations = far ? progress.deviations + 1 : progress.deviations;
    const left = deviations >= DEVIATIONS_TO_LEAVE;
    return {
      ...progress,
      status: left ? 'off-route' : 'uncertain',
      reason: left ? null : 'away-from-route',
      deviations,
      lastFixAt: fix.takenAt,
    };
  }

  const chosen = choose(plausible, progress.leg, indoors);
  if (chosen === 'behind-an-indoor-part') return uncertain('indoors');
  if (chosen === 'ambiguous') return uncertain('ambiguous');

  // Small steps back are noise; larger ones mean the visitor turned round.
  const back = chosen.leg === progress.leg && (progress.fraction - chosen.fraction) * chosen.length;
  const fraction = back !== false && back > 0 && back <= chosen.radius ? progress.fraction : chosen.fraction;

  let status: RouteProgress['status'] = 'on-route';
  if (chosen.leg === last) {
    const goal = geo.nodes.get(route.nodeIds.at(-1)!)!;
    const distance = distanceBetween(goal, geo.projection.toLocal(fix.position));
    if (distance + claimedAccuracy(fix) <= ARRIVAL_RADIUS) return arrived(route, fix.takenAt);
    if (distance <= chosen.radius + DEVIATION_MARGIN) status = 'arriving';
  }
  return {
    status,
    reason: null,
    leg: chosen.leg,
    fraction,
    deviations: 0,
    offRouteNodeId: null,
    lastFixAt: fix.takenAt,
  };
}

function confirmAt(route: RouteFound, progress: RouteProgress, nodeId: NodeId): RouteProgress {
  // The last one: a walk that began part-way along a connection can come back past its far end.
  const leg = route.nodeIds.lastIndexOf(nodeId);
  if (leg === route.edgeIds.length) return arrived(route, progress.lastFixAt);
  if (leg < 0) {
    return { ...progress, status: 'off-route', reason: null, deviations: DEVIATIONS_TO_LEAVE, offRouteNodeId: nodeId };
  }
  return { ...progress, status: 'on-route', reason: null, leg, fraction: 0, deviations: 0, offRouteNodeId: null };
}

function arrived(route: RouteFound, lastFixAt: number | null): RouteProgress {
  return {
    status: 'arrived',
    reason: null,
    leg: route.edgeIds.length - 1,
    fraction: 1,
    deviations: 0,
    offRouteNodeId: null,
    lastFixAt,
  };
}

interface LocatedLeg {
  readonly leg: number;
  readonly offset: Metres;
  /** In walking direction. */
  readonly fraction: number;
  readonly radius: Metres;
  readonly length: Metres;
}

/** The fix seen from every connection of the route; null for those without coordinates. */
function locate(geo: GeoModel, route: RouteFound, fix: PositionFix): readonly (LocatedLeg | null)[] {
  const point = geo.projection.toLocal(fix.position);
  return route.edgeIds.map((edgeId, leg) => {
    const located = geo.edges.get(edgeId);
    if (!located) return null;
    const line = located.edge.from === route.nodeIds[leg] ? located.line : [...located.line].reverse();
    return {
      leg,
      ...projectOnto(line, point),
      radius: plausibleOffset(fix, located.accuracy),
      length: line.slice(1).reduce((sum, end, i) => sum + distanceBetween(line[i]!, end), 0),
    };
  });
}

/** A route can pass near itself, so where the visitor was last decides where they are now. */
function choose(
  plausible: readonly LocatedLeg[],
  current: number,
  indoors: boolean,
): LocatedLeg | 'ambiguous' | 'behind-an-indoor-part' {
  const closest = (legs: readonly LocatedLeg[]) => legs.reduce((best, leg) => (leg.offset < best.offset ? leg : best));
  const following = plausible.filter(({ leg }) => leg === current || leg === current + 1);
  if (following.length > 0) return closest(following);

  const ahead = plausible.filter(({ leg }) => leg > current);
  const behind = plausible.filter(({ leg }) => leg < current);
  if (indoors && ahead.length === 0) return 'behind-an-indoor-part';
  if (ahead.length > 0 && behind.length > 0 && !indoors) return 'ambiguous';
  return closest(ahead.length > 0 ? ahead : behind);
}

/** What to show for the current state. */
export function guidance(model: VenueModel, route: RouteFound, progress: RouteProgress): Guidance {
  const arrival = route.steps.at(-1)!;
  if (progress.status === 'arrived') {
    return { current: arrival, next: null, distanceToNext: 0, remaining: { status: 'measured', value: 0 } };
  }
  const distances = route.edgeIds.slice(progress.leg).map((edgeId) => model.edges.get(edgeId)!.distance);
  const unmeasuredEdgeIds = route.edgeIds.slice(progress.leg).filter((_, i) => distances[i] === undefined);
  const distanceToNext = distances[0] === undefined ? null : distances[0] * (1 - progress.fraction);
  const remaining: MeasuredTotal<Metres> =
    unmeasuredEdgeIds.length > 0
      ? { status: 'not-measured', unmeasuredEdgeIds }
      : { status: 'measured', value: distances.slice(1).reduce<number>((sum, d) => sum + d!, distanceToNext!) };
  return { current: route.steps[progress.leg]!, next: route.steps[progress.leg + 1]!, distanceToNext, remaining };
}
