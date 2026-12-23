import type { NavigationEdge, NodeId } from '../../contracts';
import type { Connection, VenueModel } from '../graph';
import { MinHeap } from './heap';

/** For every node that can reach the target, the connection to take next. */
export type NextHops = ReadonlyMap<NodeId, Connection | null>;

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

/**
 * Dijkstra's algorithm, run backwards from the target so that one pass serves every
 * starting point, and so that all routes to a target agree wherever they meet.
 *
 * Cost and edge count are combined into one exact integer: cost * (nodes + 1) + edges.
 * A shortest path has fewer edges than there are nodes, so the count never spills over.
 */
export function nextHopsTo({ model, outgoing, incoming }: Network, target: NodeId): NextHops {
  const scale = model.nodes.size + 1;
  const weight = (edge: NavigationEdge) => edge.cost * scale + 1;

  const best = new Map<NodeId, number>([[target, 0]]);
  const queue = new MinHeap<NodeId>();
  queue.push(0, target);
  for (let entry = queue.pop(); entry; entry = queue.pop()) {
    const { priority, value: nodeId } = entry;
    if (priority > best.get(nodeId)!) continue;
    for (const { from, edge } of incoming.get(nodeId)!) {
      const total = priority + weight(edge);
      if (total < (best.get(from) ?? Infinity)) {
        best.set(from, total);
        queue.push(total, from);
      }
    }
  }

  // Remaining ties go to the smaller edge id; `outgoing` is already in that order.
  const next = new Map<NodeId, Connection | null>();
  for (const [nodeId, total] of best) {
    const hop = outgoing.get(nodeId)!.find(({ edge, toNodeId }) => best.get(toNodeId) === total - weight(edge));
    next.set(nodeId, nodeId === target ? null : hop!);
  }
  return next;
}

/** The connections from `start` to the target, or null if there is no way. */
export function followHops(next: NextHops, start: NodeId): readonly Connection[] | null {
  if (!next.has(start)) return null;
  const path: Connection[] = [];
  for (let hop = next.get(start); hop; hop = next.get(hop.toNodeId)) path.push(hop);
  return path;
}
