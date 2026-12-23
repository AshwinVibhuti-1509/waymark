import type {
  CheckpointId,
  DestinationId,
  DisruptionReport,
  JourneyDifference,
  RouteProfile,
  RouteQuery,
  SignagePlan,
  SignDifference,
} from '../../contracts';
import type { VenueModel } from '../graph';
import { RoutePlanner, type Way } from '../routing/planner';
import { compileWith } from '../signage/compile';
import { compareSignage } from './compare';

export interface SignageInput {
  readonly model: VenueModel;
  readonly plan: SignagePlan;
}

/** Compiles both sides and compares them. Semantics: docs/CONTRACTS.md, section 7. */
export function assessDisruption(before: SignageInput, after: SignageInput): DisruptionReport {
  const oldRoutes = new RoutePlanner(before.model);
  const newRoutes = new RoutePlanner(after.model);
  const oldSigns = compileWith(oldRoutes, before.plan);
  const newSigns = compileWith(newRoutes, after.plan);
  const signage = compareSignage(oldSigns, newSigns);

  const both = <T>(pick: (plan: SignagePlan) => readonly T[]) => [...new Set([...pick(before.plan), ...pick(after.plan)])];
  const checkpointIds = both((plan) => plan.checkpointIds);
  const destinationIds = both((plan) => plan.destinationIds);
  const profiles = both((plan) => plan.profiles);


  const journeys: JourneyDifference[] = [];
  for (const checkpointId of checkpointIds) {
    for (const destinationId of destinationIds) {
      for (const profile of profiles) {
        const query = journey(checkpointId, destinationId, profile);
        const effect = compareWays(oldRoutes.findWay(query), newRoutes.findWay(query));
        if (!effect) continue;
        const routes = { before: oldRoutes.find(query), after: newRoutes.find(query) };
        journeys.push({ checkpointId, destinationId, profile, effect, ...routes });
      }
    }
  }

  const reachable = (planner: RoutePlanner, destinationId: DestinationId) =>
    checkpointIds.some((id) => planner.findWay(journey(id, destinationId, 'standard')).status !== 'failed');

  return {
    before: oldSigns,
    after: newSigns,
    signage,
    journeys,
    affectedDestinationIds: [
      ...new Set([...journeys.map((changed) => changed.destinationId), ...signage.faces.flatMap(destinationsOf)]),
    ].sort(),
    unreachableDestinationIds: destinationIds
      .filter((id) => reachable(oldRoutes, id) && !reachable(newRoutes, id))
      .sort(),
  };
}

function journey(checkpointId: CheckpointId, destinationId: DestinationId, profile: RouteProfile): RouteQuery {
  return { origin: { kind: 'checkpoint', checkpointId }, destinationId, constraints: { profile } };
}

function compareWays(before: Way, after: Way): JourneyDifference['effect'] | null {
  if (after.status === 'failed') return before.status === 'failed' ? null : 'became-unreachable';
  if (before.status === 'failed') return 'became-reachable';
  return places(before).join() === places(after).join() ? null : 'rerouted';
}

/** Nodes and connections in walking order. */
function places(way: Exclude<Way, { status: 'failed' }>): readonly string[] {
  return way.status === 'found' ? [way.start, ...way.hops.flatMap((hop) => [hop.edge.id, hop.toNodeId])] : [way.nodeId];
}

function destinationsOf(difference: SignDifference): readonly DestinationId[] {
  switch (difference.status) {
    case 'unchanged':
      return [];
    case 'modified':
      return difference.destinationIds;
    case 'required':
      return difference.after.directions.flatMap((direction) => direction.items.map((item) => item.destinationId));
    case 'obsolete':
      return difference.before.directions.flatMap((direction) => direction.items.map((item) => item.destinationId));
  }
}
