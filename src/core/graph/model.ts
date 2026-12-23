import type {
  Activity,
  ActivityId,
  Approach,
  Checkpoint,
  CheckpointId,
  Destination,
  DestinationId,
  EdgeId,
  EventConfig,
  Floor,
  FloorId,
  FloorTransition,
  HeadingDegrees,
  NavigationEdge,
  NavigationNode,
  NodeId,
  RelativeTurn,
  Result,
} from '../../contracts';
import { validateEvent } from '../validation';
import { edgeHeadings, relativeTurn, type EdgeHeadings } from './geometry';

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

/** Headings for walking `edge` from `startNodeId` to its other end. */
export function headingsAlong(model: VenueModel, edge: NavigationEdge, startNodeId: NodeId): EdgeHeadings {
  const from = model.nodes.get(edge.from)!;
  const to = model.nodes.get(edge.to)!;
  return edgeHeadings(edge, from, to, startNodeId, changesLevel(model, edge));
}

/** The way a visitor faces at `nodeId` after this approach, or null if unknown. */
export function facingAfter(model: VenueModel, nodeId: NodeId, approach: Approach): HeadingDegrees | null {
  if (approach.kind === 'checkpoint') return model.checkpoints.get(approach.checkpointId)!.facing;
  const edge = model.edges.get(approach.edgeId)!;
  return headingsAlong(model, edge, edge.to === nodeId ? edge.from : edge.to).arrival;
}

/**
 * The ways on that a visitor sees: open, permitted, and not straight back the way they
 * came. Step-free status is irrelevant here, since stairs are visible to everyone.
 */
export function onwardOptions(model: VenueModel, nodeId: NodeId, approach: Approach): readonly Connection[] {
  return model.outgoing.get(nodeId)!.filter(
    ({ edge }) =>
      edge.availability.status === 'open' && !(approach.kind === 'edge' && approach.edgeId === edge.id),
  );
}

export interface Movement {
  readonly turn: RelativeTurn | null;
  readonly heading: HeadingDegrees | null;
  readonly transition: FloorTransition | null;
}

/** What to tell a visitor at `nodeId`, facing `facing`, who should leave along `edge`. */
export function movement(
  model: VenueModel,
  nodeId: NodeId,
  facing: HeadingDegrees | null,
  edge: NavigationEdge,
): Movement {
  const toNodeId = edge.from === nodeId ? edge.to : edge.from;
  const fromFloor = model.floors.get(model.nodes.get(nodeId)!.floorId)!;
  const toFloor = model.floors.get(model.nodes.get(toNodeId)!.floorId)!;
  const heading = headingsAlong(model, edge, nodeId).departure;
  return {
    turn: facing !== null && heading !== null ? relativeTurn(facing, heading) : null,
    heading,
    transition:
      fromFloor.level === toFloor.level
        ? null
        : {
            fromFloorId: fromFloor.id,
            toFloorId: toFloor.id,
            change: toFloor.level > fromFloor.level ? 'up' : 'down',
            by: edge.kind,
          },
  };
}

function byId<K extends string, T extends { readonly id: K }>(items: readonly T[]): Map<K, T> {
  return new Map(items.map((item) => [item.id, item]));
}
