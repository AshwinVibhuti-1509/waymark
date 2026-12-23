import type { CheckpointId, DestinationId, EdgeId, FloorId, NodeId } from './ids';
import type { HeadingDegrees, Metres, RelativeTurn, Seconds, TraversalCost } from './units';
import type { EdgeKind } from './venue';

/* COMPUTED DATA. Never stored in a document and never authored by hand. */

/**
 * 'standard'  uses every open connection.
 * 'step-free' uses only open connections whose stepFree status is 'confirmed'.
 *             Unknown is excluded.
 */
export type RouteProfile = 'standard' | 'step-free';

export interface RoutingConstraints {
  readonly profile: RouteProfile;
}

export type RouteOrigin =
  | { readonly kind: 'checkpoint'; readonly checkpointId: CheckpointId }
  /** Facing is unknown, so the first step carries no relative turn. */
  | { readonly kind: 'node'; readonly nodeId: NodeId };

export interface RouteQuery {
  readonly origin: RouteOrigin;
  readonly destinationId: DestinationId;
  readonly constraints: RoutingConstraints;
}

/** A physical total exists only if every edge on the route was measured. */
export type MeasuredTotal<Unit extends number> =
  | { readonly status: 'measured'; readonly value: Unit }
  | { readonly status: 'not-measured'; readonly unmeasuredEdgeIds: readonly EdgeId[] };

export interface FloorTransition {
  readonly fromFloorId: FloorId;
  readonly toFloorId: FloorId;
  readonly change: 'up' | 'down';
  readonly by: EdgeKind;
}

/** Leave `nodeId` along `edgeId`. */
export interface RouteMoveStep {
  readonly kind: 'move';
  readonly nodeId: NodeId;
  readonly edgeId: EdgeId;
  readonly toNodeId: NodeId;
  /** null when the incoming or the outgoing heading is unknown. */
  readonly turn: RelativeTurn | null;
  /** Diagram direction on leaving; null for level-changing edges. */
  readonly heading: HeadingDegrees | null;
  readonly transition: FloorTransition | null;
  readonly cost: TraversalCost;
  /** Plain-text English instruction. */
  readonly text: string;
}

export interface RouteArriveStep {
  readonly kind: 'arrive';
  readonly nodeId: NodeId;
  readonly text: string;
}

export type RouteStep = RouteMoveStep | RouteArriveStep;

export interface RouteFound {
  readonly status: 'found';
  readonly query: RouteQuery;
  /** One more entry than `edgeIds`. */
  readonly nodeIds: readonly NodeId[];
  readonly edgeIds: readonly EdgeId[];
  readonly totalCost: TraversalCost;
  readonly distance: MeasuredTotal<Metres>;
  readonly duration: MeasuredTotal<Seconds>;
  /** One move per edge, then exactly one arrival. */
  readonly steps: readonly RouteStep[];
}

/** Origin and destination are the same node. There is nothing to walk. */
export interface RouteAlreadyThere {
  readonly status: 'already-there';
  readonly query: RouteQuery;
  readonly nodeId: NodeId;
}

export type RouteFailureReason =
  | { readonly code: 'unknown-origin' }
  | { readonly code: 'unknown-destination' }
  | { readonly code: 'destination-disabled' }
  /**
   * No route even in the 'standard' profile. `closedEdgeIds` are the closed edges on
   * the best route that would exist if nothing were closed; empty if there is none.
   */
  | { readonly code: 'unreachable'; readonly closedEdgeIds: readonly EdgeId[] }
  /**
   * A standard route exists but no confirmed step-free one. `unverifiedEdgeIds` are
   * the 'unknown' edges on the best route that would exist if unknown edges were
   * allowed; empty if even that fails. Report them as "needs checking", never as a route.
   */
  | { readonly code: 'no-confirmed-step-free-route'; readonly unverifiedEdgeIds: readonly EdgeId[] };

export interface RouteFailure {
  readonly status: 'failed';
  readonly query: RouteQuery;
  readonly reason: RouteFailureReason;
}

export type RouteResult = RouteFound | RouteAlreadyThere | RouteFailure;
