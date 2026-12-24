import type { EdgeKind, NavigationEdge, NodeId, RelativeTurn } from '../../contracts';
import type { Movement, VenueModel } from '../graph';

const TURNS: Record<RelativeTurn, string> = {
  straight: 'Go straight',
  'slight-left': 'Bear left',
  left: 'Turn left',
  'sharp-left': 'Turn sharp left',
  'slight-right': 'Bear right',
  right: 'Turn right',
  'sharp-right': 'Turn sharp right',
  'u-turn': 'Turn around',
};

/** How to use a connection, where that is worth saying. */
const MEANS: Partial<Record<EdgeKind, string>> = {
  doorway: 'go through the doorway',
  ramp: 'take the ramp',
  lift: 'take the lift',
  stairs: 'take the stairs',
  escalator: 'take the escalator',
};

export function moveText(model: VenueModel, edge: NavigationEdge, toNodeId: NodeId, move: Movement): string {
  const next = model.nodes.get(toNodeId)!;
  const means = MEANS[edge.kind];
  const past = edge.landmark ? `, passing ${edge.landmark}` : '';

  if (move.transition) {
    const floor = model.floors.get(move.transition.toFloorId)!;
    return `${capitalize(means ?? 'go')} ${move.transition.change} to ${floor.label}${past}.`;
  }
  // Without a known facing, naming the next place is the only honest instruction.
  if (move.turn === null) return `${capitalize(means ?? 'go')} towards ${next.name}${past}.`;
  if (move.turn === 'straight' && means) return `${capitalize(means)} straight ahead towards ${next.name}${past}.`;
  return `${TURNS[move.turn]}${means ? ` and ${means}` : ''} towards ${next.name}${past}.`;
}

export function arriveText(destinationName: string): string {
  return `You have arrived at ${destinationName}.`;
}

function capitalize(text: string): string {
  return text.charAt(0).toUpperCase() + text.slice(1);
}
