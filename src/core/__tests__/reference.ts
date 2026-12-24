import type { EventConfig, NavigationEdge, RouteProfile, SignageSpecification } from '../../contracts';

/*
 * Deliberately naive re-implementations that read the raw event and share no code with
 * the engine, so that a mistake there cannot hide here.
 */

type Step = { readonly edge: NavigationEdge; readonly to: string };

function stepsFrom(event: EventConfig, node: string): Step[] {
  const steps: Step[] = [];
  for (const edge of event.venue.edges) {
    if (edge.availability.status !== 'open') continue;
    if (edge.from === node) steps.push({ edge, to: edge.to });
    else if (edge.to === node && edge.direction === 'both') steps.push({ edge, to: edge.from });
  }
  return steps;
}

/** Tries every path without repeated nodes and keeps the best by cost, length, then edge ids. */
export function bestPathByEnumeration(
  event: EventConfig,
  start: string,
  target: string,
  profile: RouteProfile,
): { readonly cost: number; readonly edgeIds: readonly string[] } | null {
  let best: { cost: number; edgeIds: readonly string[] } | null = null;
  const better = (cost: number, ids: readonly string[]): boolean => {
    if (!best || cost !== best.cost) return !best || cost < best.cost;
    if (ids.length !== best.edgeIds.length) return ids.length < best.edgeIds.length;
    const i = ids.findIndex((id, k) => id !== best!.edgeIds[k]);
    return i >= 0 && ids[i]! < best.edgeIds[i]!;
  };
  const explore = (node: string, seen: ReadonlySet<string>, cost: number, ids: readonly string[]): void => {
    if (node === target) {
      if (better(cost, ids)) best = { cost, edgeIds: ids };
      return;
    }
    for (const { edge, to } of stepsFrom(event, node)) {
      if (seen.has(to) || (profile === 'step-free' && edge.stepFree.status !== 'confirmed')) continue;
      explore(to, new Set([...seen, to]), cost + edge.cost, [...ids, edge.id]);
    }
  };
  explore(start, new Set([start]), 0, []);
  return best;
}

/** Bellman-Ford: the cost from every node to the target. For graphs too large to enumerate. */
export function costsByRelaxation(event: EventConfig, target: string, profile: RouteProfile): Map<string, number> {
  const costs = new Map<string, number>([[target, 0]]);
  for (let changed = true; changed; ) {
    changed = false;
    for (const { id } of event.venue.nodes) {
      for (const { edge, to } of stepsFrom(event, id)) {
        if (profile === 'step-free' && edge.stepFree.status !== 'confirmed') continue;
        const cost = (costs.get(to) ?? Infinity) + edge.cost;
        if (cost < (costs.get(id) ?? Infinity)) {
          costs.set(id, cost);
          changed = true;
        }
      }
    }
  }
  return costs;
}

/** Follows printed signs only. Returns the edges walked, or null if the visitor gets stuck. */
export function followSigns(
  event: EventConfig,
  signage: SignageSpecification,
  checkpointId: string,
  destinationId: string,
  profile: RouteProfile,
): readonly string[] | null {
  const goal = event.destinations.find((destination) => destination.id === destinationId)!.nodeId;
  let node: string = event.checkpoints.find((checkpoint) => checkpoint.id === checkpointId)!.nodeId;
  let cameBy: string | null = null;
  const walked: string[] = [];
  while (node !== goal) {
    if (walked.length > event.venue.edges.length * 2) return null;
    const face = signage.faces.find(
      (candidate) =>
        candidate.nodeId === node &&
        (candidate.approach.kind === 'edge'
          ? candidate.approach.edgeId === cameBy
          : cameBy === null && candidate.approach.checkpointId === checkpointId),
    );
    const told = (face?.directions ?? []).filter((direction) =>
      direction.items.some((item) => item.destinationId === destinationId && item.profiles.includes(profile)),
    );
    const ways = stepsFrom(event, node).filter((step) => step.edge.id !== cameBy);
    const taken: Step | undefined =
      told.length === 1
        ? ways.find((way) => way.edge.id === told[0]!.outgoingEdgeId)
        : told.length === 0 && ways.length === 1
          ? ways[0]
          : undefined;
    if (!taken || (profile === 'step-free' && taken.edge.stepFree.status !== 'confirmed')) return null;
    walked.push(taken.edge.id);
    cameBy = taken.edge.id;
    node = taken.to;
  }
  return walked;
}
