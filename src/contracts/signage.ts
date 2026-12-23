import type { CheckpointId, DestinationId, EdgeId, EventId, NodeId, SignFaceId } from './ids';
import type { FloorTransition, RouteFailureReason, RouteProfile } from './routing';
import type { HeadingDegrees, RelativeTurn } from './units';

/**
 * How a visitor comes to be standing in front of a sign. Left and right mean
 * nothing without it.
 */
export type Approach =
  /** Arrived by walking along this edge. Facing = the edge's arrival heading. */
  | { readonly kind: 'edge'; readonly edgeId: EdgeId }
  /** Started here. Facing = the checkpoint's `facing`. */
  | { readonly kind: 'checkpoint'; readonly checkpointId: CheckpointId };

/* ---- SOURCE DATA: the organizer's signage decisions ---- */

/**
 * How the physical signs differ from what the compiler proposes. Applied in two
 * passes: every suppression first, then every addition. To redirect a sign, suppress
 * the compiled direction and add another. Adding without suppressing yields a
 * conflict, which is reported rather than resolved.
 *
 * An override that no longer fits the venue (its node, approach, destination or edge is
 * gone or not attached to the node) is ignored by the compiler and flagged as
 * 'stale-override' by validation. An added direction MAY point at a closed or one-way
 * edge: a wrong sign is a real situation, and the coverage check reports it.
 */
export type SignOverride =
  /** The whole face is absent: not installed, lost or damaged. */
  | { readonly kind: 'suppress-face'; readonly nodeId: NodeId; readonly approach: Approach }
  | {
      readonly kind: 'suppress-direction';
      readonly nodeId: NodeId;
      readonly approach: Approach;
      readonly destinationId: DestinationId;
      readonly profile: RouteProfile;
    }
  | {
      readonly kind: 'add-direction';
      readonly nodeId: NodeId;
      readonly approach: Approach;
      readonly destinationId: DestinationId;
      readonly profile: RouteProfile;
      readonly outgoingEdgeId: EdgeId;
    };

/** What to compile signs for. */
export interface SignagePlan {
  readonly checkpointIds: readonly CheckpointId[];
  readonly destinationIds: readonly DestinationId[];
  readonly profiles: readonly RouteProfile[];
  readonly overrides: readonly SignOverride[];
}

/* ---- COMPUTED DATA ---- */

export interface SignItem {
  readonly destinationId: DestinationId;
  /** The destination's name at compile time. */
  readonly label: string;
  /** Profiles this direction is valid for, in the order 'standard', 'step-free'. */
  readonly profiles: readonly RouteProfile[];
  readonly source: 'compiled' | 'override';
}

/** One arrow on a sign face and the destinations that share it. */
export interface SignDirection {
  readonly outgoingEdgeId: EdgeId;
  /** null when the visitor's facing or the outgoing heading is unknown. */
  readonly turn: RelativeTurn | null;
  readonly heading: HeadingDegrees | null;
  readonly transition: FloorTransition | null;
  readonly items: readonly SignItem[];
}

/** What one approaching visitor reads at one node. */
export interface SignFace {
  /** `${nodeId}:edge:${edgeId}` or `${nodeId}:checkpoint:${checkpointId}`; stable across compilations. */
  readonly id: SignFaceId;
  readonly nodeId: NodeId;
  readonly approach: Approach;
  readonly facing: HeadingDegrees | null;
  /** The QR checkpoint to print on this face, if it has one. */
  readonly checkpointId: CheckpointId | null;
  readonly directions: readonly SignDirection[];
}

/** One face tells the same visitor to take different edges to the same destination. */
export interface SignConflict {
  readonly faceId: SignFaceId;
  readonly destinationId: DestinationId;
  readonly profile: RouteProfile;
  readonly outgoingEdgeIds: readonly EdgeId[];
}

/** A requested journey for which no signs could be compiled. */
export interface UnsignedJourney {
  readonly checkpointId: CheckpointId;
  readonly destinationId: DestinationId;
  readonly profile: RouteProfile;
  readonly reason: RouteFailureReason;
}

export interface SignageSpecification {
  readonly compilerVersion: string;
  readonly eventId: EventId;
  /** Sorted by id. */
  readonly faces: readonly SignFace[];
  readonly conflicts: readonly SignConflict[];
  readonly unsigned: readonly UnsignedJourney[];
}
