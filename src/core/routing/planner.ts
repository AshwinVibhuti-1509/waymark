import type {
  Approach,
  EdgeId,
  MeasuredTotal,
  NavigationEdge,
  NodeId,
  RouteFailureReason,
  RouteFound,
  RouteQuery,
  RouteResult,
  RouteStep,
} from '../../contracts';
import { facingAfter, movement, type Connection, type VenueModel } from '../graph';
import { arriveText, moveText } from './instructions';
import { distancesTo, pathFrom, usableNetwork, type Distances, type Network } from './paths';

type EdgeRule = 'standard' | 'step-free' | 'step-free-or-unknown' | 'ignoring-closures';

const RULES: Record<EdgeRule, (edge: NavigationEdge) => boolean> = {
  standard: (edge) => isOpen(edge),
  'step-free': (edge) => isOpen(edge) && edge.stepFree.status === 'confirmed',
  'step-free-or-unknown': (edge) => isOpen(edge) && edge.stepFree.status !== 'not-step-free',
  'ignoring-closures': () => true,
};

/** An answer without the descriptions, which cost far more than finding the way. */
export type Way =
  | { readonly status: 'found'; readonly start: NodeId; readonly hops: readonly Connection[] }
  | { readonly status: 'already-there'; readonly nodeId: NodeId }
  | { readonly status: 'failed'; readonly reason: RouteFailureReason };

/**
 * Answers many queries about one model, computing each destination only once. Internal:
 * the interface calls `findRoute`.
 */
export class RoutePlanner {
  readonly model: VenueModel;
  readonly #networks = new Map<EdgeRule, Network>();
  readonly #distances = new Map<string, Distances>();

  constructor(model: VenueModel) {
    this.model = model;
  }

  find(query: RouteQuery): RouteResult {
    const way = this.findWay(query);
    return way.status === 'found' ? this.describe(query, way.start, way.hops) : { query, ...way };
  }

  findWay({ origin, destinationId, constraints }: RouteQuery): Way {
    const { model } = this;
    const fail = (reason: RouteFailureReason): Way => ({ status: 'failed', reason });

    const start = origin.kind === 'checkpoint' ? model.checkpoints.get(origin.checkpointId)?.nodeId : origin.nodeId;
    if (start === undefined || !model.nodes.has(start)) return fail({ code: 'unknown-origin' });
    const destination = model.destinations.get(destinationId);
    if (!destination) return fail({ code: 'unknown-destination' });
    if (!destination.enabled) return fail({ code: 'destination-disabled' });

    const target = destination.nodeId;
    if (start === target) return { status: 'already-there', nodeId: start };

    const path = this.#path(start, target, constraints.profile);
    if (path) return { status: 'found', start, hops: path };

    if (!this.#path(start, target, 'standard')) {
      const withoutClosures = this.#path(start, target, 'ignoring-closures') ?? [];
      return fail({ code: 'unreachable', closedEdgeIds: idsWhere(withoutClosures, (edge) => !isOpen(edge)) });
    }
    const ifUnknownWereFine = this.#path(start, target, 'step-free-or-unknown') ?? [];
    return fail({
      code: 'no-confirmed-step-free-route',
      unverifiedEdgeIds: idsWhere(ifUnknownWereFine, (edge) => edge.stepFree.status === 'unknown'),
    });
  }

  #path(start: NodeId, target: NodeId, rule: EdgeRule): readonly Connection[] | null {
    return pathFrom(this.distances(target, rule), start);
  }

  distances(target: NodeId, rule: EdgeRule): Distances {
    const key = `${rule}:${target}`;
    let distances = this.#distances.get(key);
    if (!distances) {
      const network = this.#networks.get(rule) ?? usableNetwork(this.model, RULES[rule]);
      this.#networks.set(rule, network);
      distances = distancesTo(network, target);
      this.#distances.set(key, distances);
    }
    return distances;
  }

  describe(query: RouteQuery, start: NodeId, path: readonly Connection[]): RouteFound {
    const { model } = this;
    const steps: RouteStep[] = [];
    let nodeId = start;
    let approach: Approach | null = query.origin.kind === 'checkpoint' ? query.origin : null;
    for (const { edge, toNodeId } of path) {
      const facing = approach && facingAfter(model, nodeId, approach);
      const move = movement(model, nodeId, facing, edge);
      const text = moveText(model, edge, toNodeId, move);
      steps.push({ kind: 'move', nodeId, edgeId: edge.id, toNodeId, ...move, cost: edge.cost, text });
      nodeId = toNodeId;
      approach = { kind: 'edge', edgeId: edge.id };
    }
    steps.push({ kind: 'arrive', nodeId, text: arriveText(model.destinations.get(query.destinationId)!.name) });

    return {
      status: 'found',
      query,
      nodeIds: [start, ...path.map((hop) => hop.toNodeId)],
      edgeIds: path.map((hop) => hop.edge.id),
      totalCost: path.reduce((sum, hop) => sum + hop.edge.cost, 0),
      distance: total(path, (edge) => edge.distance),
      duration: total(path, (edge) => edge.duration),
      steps,
    };
  }
}

function isOpen(edge: NavigationEdge): boolean {
  return edge.availability.status === 'open';
}

function idsWhere(path: readonly Connection[], test: (edge: NavigationEdge) => boolean): readonly EdgeId[] {
  return path.filter((hop) => test(hop.edge)).map((hop) => hop.edge.id);
}

function total(
  path: readonly Connection[],
  measure: (edge: NavigationEdge) => number | undefined,
): MeasuredTotal<number> {
  const unmeasuredEdgeIds = idsWhere(path, (edge) => measure(edge) === undefined);
  return unmeasuredEdgeIds.length > 0
    ? { status: 'not-measured', unmeasuredEdgeIds }
    : { status: 'measured', value: path.reduce((sum, hop) => sum + measure(hop.edge)!, 0) };
}
