import type { ActivityId, CheckpointId, DestinationId, EdgeId, NodeId, SignFaceId } from './ids';
import type { RouteProfile, RouteResult } from './routing';
import type { SignFace, SignageSpecification } from './signage';
import type { TraversalCost } from './units';
import type { NavigationEdge } from './venue';

/* ---- SOURCE DATA: an edit to an event ---- */

export type VenueChange =
  | { readonly kind: 'close-edge'; readonly edgeId: EdgeId; readonly reason?: string }
  | { readonly kind: 'reopen-edge'; readonly edgeId: EdgeId }
  | { readonly kind: 'add-edge'; readonly edge: NavigationEdge }
  | { readonly kind: 'remove-edge'; readonly edgeId: EdgeId }
  | { readonly kind: 'set-edge-cost'; readonly edgeId: EdgeId; readonly cost: TraversalCost }
  | { readonly kind: 'move-destination'; readonly destinationId: DestinationId; readonly nodeId: NodeId }
  | { readonly kind: 'disable-destination'; readonly destinationId: DestinationId }
  | { readonly kind: 'enable-destination'; readonly destinationId: DestinationId }
  | { readonly kind: 'move-activity'; readonly activityId: ActivityId; readonly destinationId: DestinationId };

/* ---- COMPUTED DATA ---- */

/**
 * Comparison of what is PRINTED on a face: arrows (turn, or heading if turn is null),
 * labels, profiles and floor transitions. A different outgoing edge behind an
 * identical print leaves the physical sign valid, so it counts as unchanged.
 */
export type SignDifference =
  | { readonly status: 'unchanged'; readonly faceId: SignFaceId; readonly before: SignFace; readonly after: SignFace }
  | {
      readonly status: 'modified';
      readonly faceId: SignFaceId;
      readonly before: SignFace;
      readonly after: SignFace;
      /** Destinations whose direction was added, removed or altered on this face. */
      readonly destinationIds: readonly DestinationId[];
    }
  | { readonly status: 'required'; readonly faceId: SignFaceId; readonly after: SignFace }
  | { readonly status: 'obsolete'; readonly faceId: SignFaceId; readonly before: SignFace };

export interface SignageDifference {
  /** Every face of either specification exactly once, sorted by id. */
  readonly faces: readonly SignDifference[];
}

export interface JourneyDifference {
  readonly checkpointId: CheckpointId;
  readonly destinationId: DestinationId;
  readonly profile: RouteProfile;
  readonly effect: 'rerouted' | 'became-unreachable' | 'became-reachable';
  readonly before: RouteResult;
  readonly after: RouteResult;
}

export interface DisruptionReport {
  readonly before: SignageSpecification;
  readonly after: SignageSpecification;
  readonly signage: SignageDifference;
  /** Only journeys that differ. */
  readonly journeys: readonly JourneyDifference[];
  readonly affectedDestinationIds: readonly DestinationId[];
  /** Reachable before from at least one planned checkpoint, and now from none (standard profile). */
  readonly unreachableDestinationIds: readonly DestinationId[];
}
