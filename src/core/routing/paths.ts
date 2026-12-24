import type { NavigationEdge, NodeId } from '../../contracts';
import type { Connection, VenueModel } from '../graph';
import { MinHeap } from './heap';

/** The usable part of a venue, indexed in both directions. Shared by many searches. */
export interface Network {
  readonly model: VenueModel;
  readonly outgoing: ReadonlyMap<NodeId, readonly Connection[]>;
  readonly incoming: ReadonlyMap<NodeId, readonly { readonly from: NodeId; readonly edge: NavigationEdge }[]>;
}

export function usableNetwork(model: VenueModel, usable: (edge: NavigationEdge) => boolean): Network {
  const outgoing = new Map<NodeId, readonly Connection[]>();
  const incoming = new Map<NodeId, { from: NodeId; edge: NavigationEdge }[]>();
  for (const nodeId of model.nodes.keys()) incoming.set(nodeId, []);
  for (const [from, connections] of model.outgoing) {
    const kept = connections.filter(({ edge }) => usable(edge));
    outgoing.set(from, kept);
    for (const { edge, toNodeId } of kept) incoming.get(toNodeId)!.push({ from, edge });
  }
  return { model, outgoing, incoming };
}

/** The result of one search: how far every node that can reach the target is from it. */
export interface Distances {
  readonly network: Network;
  readonly target: NodeId;
  readonly weights: ReadonlyMap<NodeId, number>;
}

/**
 * Cost and edge count combined into one exact integer: cost * (nodes + 1) + edges. A
 * shortest path has fewer edges than there are nodes, so the count never spills over.
 */
export function weightOf(edge: NavigationEdge, { model }: Network): number {
  return edge.cost * (model.nodes.size + 1) + 1;
}

/**
 * Dijkstra's algorithm, run backwards from the target so that one search serves every
 * starting point, and so that all routes to a target agree wherever they meet.
 */
export function distancesTo(network: Network, target: NodeId): Distances {
  const weights = new Map<NodeId, number>([[target, 0]]);
  const queue = new MinHeap<NodeId>();
  queue.push(0, target);
  for (let entry = queue.pop(); entry; entry = queue.pop()) {
    const { priority, value: nodeId } = entry;
    if (priority > weights.get(nodeId)!) continue;
    for (const { from, edge } of network.incoming.get(nodeId)!) {
      const total = priority + weightOf(edge, network);
      if (total < (weights.get(from) ?? Infinity)) {
        weights.set(from, total);
        queue.push(total, from);
      }
    }
  }
  return { network, target, weights };
}

/**
 * The connections from `start` to the target, or null if there is no way. Where several
 * are equally good, `outgoing` lists the one with the smallest edge id first.
 */
export function pathFrom({ network, target, weights }: Distances, start: NodeId): readonly Connection[] | null {
  if (!weights.has(start)) return null;
  const path: Connection[] = [];
  for (let nodeId = start; nodeId !== target; ) {
    const remaining = weights.get(nodeId)!;
    const hop = network.outgoing
      .get(nodeId)!
      .find(({ edge, toNodeId }) => weights.get(toNodeId) === remaining - weightOf(edge, network))!;
    path.push(hop);
    nodeId = hop.toNodeId;
  }
  return path;
}
