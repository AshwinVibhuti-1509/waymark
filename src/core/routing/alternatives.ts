import type { AlternativesResult, EdgeId, NodeId, RouteQuery } from '../../contracts';
import type { Connection, VenueModel } from '../graph';
import { RoutePlanner } from './planner';
import { simplePaths } from './simple-paths';

export interface AlternativeOptions {
  /** Including the best route. */
  readonly count?: number;
  /** An alternative, and each of its departures from the best route, may cost this many times the cheapest way. */
  readonly maxStretch?: number;
  /** The part of the cheaper of two routes that they may have in common. */
  readonly maxShared?: number;
}

/** Paths looked at before giving up; a dense venue has millions of near-copies. */
const MAX_EXAMINED = 200;

/**
 * The best route and a few that a visitor would recognize as different. Semantics:
 * docs/NAVIGATION.md, section 3.
 */
export function findAlternatives(
  model: VenueModel,
  query: RouteQuery,
  { count = 3, maxStretch = 1.5, maxShared = 0.7 }: AlternativeOptions = {},
): AlternativesResult {
  const planner = new RoutePlanner(model);
  const best = planner.findWay(query);
  if (best.status !== 'found') return { query, ...best };

  const { profile } = query.constraints;
  const nodeCount = model.nodes.size;
  const cheapest = (from: NodeId, to: NodeId) =>
    Math.floor(planner.distances(to, profile).weights.get(from)! / (nodeCount + 1));
  const hasDetour = (path: readonly Connection[]) =>
    departures(best.start, path, best.hops).some(({ from, to, cost }) => cost > maxStretch * cheapest(from, to));

  const maxCost = Math.floor(maxStretch * costOf(best.hops));
  const target = best.hops.at(-1)!.toNodeId;
  const chosen: (readonly Connection[])[] = [];
  let examined = 0;
  let complete = true;
  for (const path of simplePaths(planner.distances(target, profile), best.start, maxCost * (nodeCount + 1) + nodeCount)) {
    if (chosen.length === 0 || (chosen.every((other) => shared(path, other) <= maxShared) && !hasDetour(path))) {
      chosen.push(path);
    }
    if (chosen.length >= count) break;
    examined += 1;
    if (examined === MAX_EXAMINED) {
      complete = false;
      break;
    }
  }
  return { status: 'found', routes: chosen.map((path) => planner.describe(query, best.start, path)), complete };
}

function costOf(path: readonly Connection[]): number {
  return path.reduce((sum, hop) => sum + hop.edge.cost, 0);
}

function idsOf(path: readonly Connection[]): ReadonlySet<EdgeId> {
  return new Set(path.map((hop) => hop.edge.id));
}

function shared(a: readonly Connection[], b: readonly Connection[]): number {
  const inB = idsOf(b);
  return costOf(a.filter((hop) => inB.has(hop.edge.id))) / Math.min(costOf(a), costOf(b));
}

/** The stretches of `path` that `main` does not use. */
function departures(start: NodeId, path: readonly Connection[], main: readonly Connection[]) {
  const inMain = idsOf(main);
  const found: { from: NodeId; to: NodeId; cost: number }[] = [];
  let node = start;
  let open = false;
  for (const { edge, toNodeId } of path) {
    if (inMain.has(edge.id)) open = false;
    else if (open) {
      const last = found.at(-1)!;
      last.to = toNodeId;
      last.cost += edge.cost;
    } else {
      found.push({ from: node, to: toNodeId, cost: edge.cost });
      open = true;
    }
    node = toNodeId;
  }
  return found;
}
