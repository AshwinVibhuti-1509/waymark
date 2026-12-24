import type { EdgeId, NodeId } from '../../contracts';
import type { Connection } from '../graph';
import { MinHeap } from './heap';
import { pathFrom, weightOf, type Distances, type Network } from './paths';

/**
 * All paths that keep the first hops of a known path up to some node, and there take none
 * of the excluded connections. `path` is the best of them.
 */
interface Candidate {
  readonly path: readonly Connection[];
  readonly weight: number;
  readonly kept: number;
  readonly excluded: ReadonlySet<EdgeId>;
}

/**
 * Yen's algorithm: every path without repeated nodes, best first, in the order `findRoute`
 * uses (cost, then fewer edges, then smaller edge ids). Lawler's refinement splits what
 * remains after each path into disjoint sets, so none is produced twice.
 */
export function* simplePaths(distances: Distances, start: NodeId, maxWeight: number): Generator<readonly Connection[]> {
  const { network, target, weights } = distances;
  const first = pathFrom(distances, start);
  if (!first || weights.get(start)! > maxWeight) return;
  const weigh = (path: readonly Connection[]) => path.reduce((sum, hop) => sum + weightOf(hop.edge, network), 0);
  const candidates: Candidate[] = [{ path: first, weight: weigh(first), kept: 0, excluded: new Set() }];

  while (candidates.length > 0) {
    let least = 0;
    for (let i = 1; i < candidates.length; i += 1) if (precedes(candidates[i]!, candidates[least]!)) least = i;
    const [{ path, kept, excluded }] = candidates.splice(least, 1) as [Candidate];
    yield path;

    const visited = new Set<NodeId>();
    let node = start;
    let walked = 0;
    path.forEach((hop, i) => {
      if (i >= kept) {
        const avoided = new Set(i === kept ? excluded : []).add(hop.edge.id);
        // The unrestricted distance is a lower bound, which saves most searches.
        const rest =
          walked + weights.get(node)! <= maxWeight
            ? bestRest(network, node, target, visited, avoided, maxWeight - walked)
            : null;
        if (rest) {
          const next = [...path.slice(0, i), ...rest];
          candidates.push({ path: next, weight: weigh(next), kept: i, excluded: avoided });
        }
      }
      visited.add(node);
      node = hop.toNodeId;
      walked += weightOf(hop.edge, network);
    });
  }
}

function precedes(a: Candidate, b: Candidate): boolean {
  if (a.weight !== b.weight) return a.weight < b.weight;
  // Equal weight means equally many edges.
  const i = a.path.findIndex((hop, k) => hop.edge.id !== b.path[k]!.edge.id);
  return i >= 0 && a.path[i]!.edge.id < b.path[i]!.edge.id;
}

/** The best way from `start` that avoids some nodes everywhere and some connections at the start. */
function bestRest(
  network: Network,
  start: NodeId,
  target: NodeId,
  avoidedNodes: ReadonlySet<NodeId>,
  avoidedEdges: ReadonlySet<EdgeId>,
  maxWeight: number,
): readonly Connection[] | null {
  const weights = new Map<NodeId, number>([[target, 0]]);
  const queue = new MinHeap<NodeId>();
  queue.push(0, target);
  for (;;) {
    const entry = queue.pop();
    if (!entry || entry.priority > maxWeight) return null;
    if (entry.value === start) break;
    if (entry.priority > weights.get(entry.value)!) continue;
    for (const { from, edge } of network.incoming.get(entry.value)!) {
      if (avoidedNodes.has(from) || (from === start && avoidedEdges.has(edge.id))) continue;
      const total = entry.priority + weightOf(edge, network);
      if (total < (weights.get(from) ?? Infinity)) {
        weights.set(from, total);
        queue.push(total, from);
      }
    }
  }

  const path: Connection[] = [];
  for (let node = start; node !== target; node = path.at(-1)!.toNodeId) {
    const remaining = weights.get(node)!;
    path.push(
      network.outgoing
        .get(node)!
        .find(
          ({ edge, toNodeId }) =>
            weights.get(toNodeId) === remaining - weightOf(edge, network) &&
            !(node === start && avoidedEdges.has(edge.id)),
        )!,
    );
  }
  return path;
}
