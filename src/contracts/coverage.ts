import type { CheckpointId, DestinationId, EdgeId, NodeId, SignFaceId } from './ids';
import type { RouteProfile } from './routing';
import type { Approach } from './signage';

/* COMPUTED DATA. A deterministic check that the directions are complete. It is not
 * a prediction of how people behave. The visitor model is docs/CONTRACTS.md, section 6. */

export interface CoverageQuery {
  readonly checkpointIds: readonly CheckpointId[];
  readonly destinationIds: readonly DestinationId[];
  readonly profiles: readonly RouteProfile[];
}

export interface WalkStep {
  readonly nodeId: NodeId;
  readonly approach: Approach;
  /** 'sign' = a face said so; 'only-way' = there was a single onward option. */
  readonly basis: 'sign' | 'only-way';
  readonly signFaceId: SignFaceId | null;
  readonly edgeId: EdgeId;
}

/** The exact decision that could not be resolved. */
export type NavigationFailure =
  | {
      readonly code: 'missing-direction';
      readonly nodeId: NodeId;
      readonly approach: Approach;
      /** The face that omits the destination, or null if there is no face at all. */
      readonly signFaceId: SignFaceId | null;
      readonly optionEdgeIds: readonly EdgeId[];
    }
  | {
      readonly code: 'conflicting-directions';
      readonly nodeId: NodeId;
      readonly signFaceId: SignFaceId;
      readonly outgoingEdgeIds: readonly EdgeId[];
    }
  /** The visitor is back in a (node, approach) state already visited. */
  | { readonly code: 'loop'; readonly cycleNodeIds: readonly NodeId[] }
  /** The direction, or the only way on, uses an edge the visitor may not take. */
  | {
      readonly code: 'blocked';
      readonly nodeId: NodeId;
      readonly edgeId: EdgeId;
      readonly cause: 'closed' | 'wrong-way' | 'not-confirmed-step-free';
    }
  | { readonly code: 'dead-end'; readonly nodeId: NodeId }
  | { readonly code: 'destination-disabled' }
  /** The query names something this event does not contain. */
  | { readonly code: 'unknown-checkpoint' }
  | { readonly code: 'unknown-destination' };

export type WalkOutcome =
  | { readonly status: 'arrived' }
  | { readonly status: 'failed'; readonly failure: NavigationFailure };

export interface VisitorWalk {
  readonly checkpointId: CheckpointId;
  readonly destinationId: DestinationId;
  readonly profile: RouteProfile;
  readonly steps: readonly WalkStep[];
  readonly outcome: WalkOutcome;
}

export interface CoverageResult {
  /** One per checkpoint x destination x profile, in query order. */
  readonly walks: readonly VisitorWalk[];
  readonly arrivedCount: number;
  readonly failedCount: number;
}
