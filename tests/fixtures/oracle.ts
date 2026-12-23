import type {
  Venue,
  EventConfig,
  DiagramPoint,
  SignageSpecification,
  RouteProfile,
  EdgeId,
} from '../../src/contracts';

// Small graphs only. Positive costs imply every optimum is simple.
// Enumerate all tied winners without using production adjacency or tie-breaking.
export function paths(venue: Venue, start: string, end: string, profile: RouteProfile = 'standard') {
  const ids = new Set<string>(venue.nodes.map((n) => n.id));
  if (
    !ids.has(start) ||
    !ids.has(end) ||
    venue.edges.some((e) => !ids.has(e.from) || !ids.has(e.to) || !Number.isSafeInteger(e.cost) || e.cost < 1)
  )
    throw new RangeError('Invalid graph or endpoint');
  let best = Infinity,
    winners: { nodeIds: string[]; edgeIds: string[]; totalCost: number }[] = [];
  function visit(nodeIds: string[], edgeIds: string[], totalCost: number) {
    if (totalCost > best) return;
    const here = nodeIds.at(-1);
    if (here === end) {
      if (totalCost < best) winners = [];
      best = totalCost;
      winners.push({ nodeIds, edgeIds, totalCost });
      return;
    }
    for (const e of venue.edges) {
      if (e.availability.status !== 'open' || (profile === 'step-free' && e.stepFree.status !== 'confirmed'))
        continue;
      const next = e.from === here ? e.to : e.to === here && e.direction === 'both' ? e.from : null;
      if (next && !nodeIds.includes(next)) visit([...nodeIds, next], [...edgeIds, e.id], totalCost + e.cost);
    }
  }
  visit([start], [], 0);
  return winners.sort((a, b) => {
    const length = a.edgeIds.length - b.edgeIds.length;
    if (length) return length;
    const i = a.edgeIds.findIndex((id, j) => id !== b.edgeIds[j]);
    return i === -1 ? 0 : a.edgeIds[i]! < b.edgeIds[i]! ? -1 : 1;
  });
}

// On the flat fixture a positive cross product in screen coordinates is right.
export function quarterTurn(a: DiagramPoint, b: DiagramPoint, c: DiagramPoint) {
  const cross = (b.x - a.x) * (c.y - b.y) - (b.y - a.y) * (c.x - b.x);
  if (!cross) throw Error('Expected a corner');
  return cross > 0 ? 'right' : 'left';
}

export function walk(
  event: EventConfig,
  faces: SignageSpecification['faces'],
  checkpointId: string,
  destinationId: string,
  profile: RouteProfile = 'standard',
) {
  const dest = event.destinations.find((d) => d.id === destinationId)!;
  let node = event.checkpoints.find((c) => c.id === checkpointId)!.nodeId;
  let incoming: EdgeId | null = null;
  const seen = new Set(),
    trace: EdgeId[] = [];
  const finish = (code: string) => ({ code, node, trace });
  if (!dest.enabled) return finish('destination-disabled');
  while (node !== dest.nodeId) {
    const key: string = node + (incoming ? ':edge:' + incoming : ':checkpoint:' + checkpointId);
    if (seen.has(key)) return finish('loop');
    seen.add(key);
    const arrows = faces.find((f) => f.id === key)?.directions ?? [];
    const choices = new Set(
      arrows
        .filter((a) => a.items.some((i) => i.destinationId === destinationId && i.profiles.includes(profile)))
        .map((a) => a.outgoingEdgeId),
    );
    if (choices.size > 1) return finish('conflicting-directions');
    const incident = event.venue.edges.filter((e) => e.from === node || e.to === node);
    const options = incident.filter(
      (e) =>
        e.id !== incoming && e.availability.status === 'open' && (e.from === node || e.direction === 'both'),
    );
    if (!choices.size && options.length !== 1)
      return finish(options.length ? 'missing-direction' : 'dead-end');
    const selected = choices.size ? incident.find((e) => choices.has(e.id)) : options[0];
    if (!selected) throw Error('Detached direction');
    if (selected.availability.status === 'closed') return finish('closed');
    if (selected.from !== node && selected.direction === 'forward') return finish('wrong-way');
    if (profile === 'step-free' && selected.stepFree.status !== 'confirmed')
      return finish('not-confirmed-step-free');
    trace.push(selected.id);
    incoming = selected.id;
    node = selected.from === node ? selected.to : selected.from;
  }
  return finish('arrived');
}
