import type {
  Activity,
  ActivityId,
  Checkpoint,
  CheckpointId,
  Destination,
  DestinationId,
  EdgeId,
  EventConfig,
  Floor,
  FloorId,
  NavigationEdge,
  NavigationNode,
  NodeId,
  Result,
} from '../../contracts';
import { validateEvent } from '../validation/semantics';

declare const validated: unique symbol;

/** One way of leaving a node. */
export interface Connection {
  readonly edge: NavigationEdge;
  readonly toNodeId: NodeId;
}

/**
 * An event that passed validation, with lookups. Every engine function takes a
 * VenueModel, so the engine never sees dangling references or duplicate ids.
 * Obtain one only from `buildVenueModel`, and build a new one after every edit.
 */
export interface VenueModel {
  readonly [validated]: true;
  readonly event: EventConfig;
  readonly floors: ReadonlyMap<FloorId, Floor>;
  readonly nodes: ReadonlyMap<NodeId, NavigationNode>;
  readonly edges: ReadonlyMap<EdgeId, NavigationEdge>;
  readonly destinations: ReadonlyMap<DestinationId, Destination>;
  readonly activities: ReadonlyMap<ActivityId, Activity>;
  readonly checkpoints: ReadonlyMap<CheckpointId, Checkpoint>;
  /**
   * Connections leaving each node in a permitted direction, sorted by edge id.
   * Closed edges are INCLUDED: check `edge.availability`.
   */
  readonly outgoing: ReadonlyMap<NodeId, readonly Connection[]>;
}

/** Fails if the event has any issue of severity 'error'. */
export function buildVenueModel(event: EventConfig): Result<VenueModel> {
  const errors = validateEvent(event).filter((issue) => issue.severity === 'error');
  if (errors.length > 0) return { ok: false, issues: errors };

  const outgoing = new Map<NodeId, Connection[]>(event.venue.nodes.map((node) => [node.id, []]));
  for (const edge of event.venue.edges) {
    outgoing.get(edge.from)!.push({ edge, toNodeId: edge.to });
    if (edge.direction === 'both') outgoing.get(edge.to)!.push({ edge, toNodeId: edge.from });
  }
  for (const connections of outgoing.values()) {
    connections.sort((a, b) => (a.edge.id < b.edge.id ? -1 : a.edge.id > b.edge.id ? 1 : 0));
  }

  const model: Omit<VenueModel, typeof validated> = {
    event,
    floors: byId(event.venue.floors),
    nodes: byId(event.venue.nodes),
    edges: byId(event.venue.edges),
    destinations: byId(event.destinations),
    activities: byId(event.activities),
    checkpoints: byId(event.checkpoints),
    outgoing,
  };
  return { ok: true, value: model as VenueModel };
}

/** Whether travelling this edge takes the visitor to another storey. */
export function changesLevel(model: VenueModel, edge: NavigationEdge): boolean {
  const levelOf = (id: NodeId) => model.floors.get(model.nodes.get(id)!.floorId)!.level;
  return levelOf(edge.from) !== levelOf(edge.to);
}

function byId<K extends string, T extends { readonly id: K }>(items: readonly T[]): Map<K, T> {
  return new Map(items.map((item) => [item.id, item]));
}
