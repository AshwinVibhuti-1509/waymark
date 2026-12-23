import type { BuildingId, EdgeId, FloorId, NodeId, SpaceId } from './ids';
import type { DiagramPoint, HeadingDegrees, Metres, Seconds, TraversalCost } from './units';

/* SOURCE DATA. Everything in this file is authored by an organizer. */

export interface Building {
  readonly id: BuildingId;
  readonly name: string;
  /** Presentation only. Not used for routing. */
  readonly footprint?: readonly DiagramPoint[];
}

export interface Floor {
  readonly id: FloorId;
  /** null = open-air site ground, which belongs to no building. */
  readonly buildingId: BuildingId | null;
  /**
   * Storey number, comparable across the whole venue. Site ground and the ground
   * floors that open onto it share a level. An edge changes level when the levels
   * of its endpoints differ; that alone decides whether it is a floor transition.
   */
  readonly level: number;
  readonly label: string;
}

export type SpaceKind = 'room' | 'hall' | 'corridor' | 'open-area' | 'restricted';

/** A drawn area. Presentation only: routing uses nodes and edges exclusively. */
export interface Space {
  readonly id: SpaceId;
  readonly floorId: FloorId;
  readonly kind: SpaceKind;
  readonly name: string;
  /** Closed implicitly; at least three points. */
  readonly outline: readonly DiagramPoint[];
}

export type NavigationNodeKind =
  | 'entrance'
  | 'junction'
  | 'room'
  /** A landing for stairs, a lift, a ramp or an escalator. */
  | 'landing'
  | 'waypoint';

export interface NavigationNode {
  readonly id: NodeId;
  readonly floorId: FloorId;
  readonly kind: NavigationNodeKind;
  readonly name: string;
  readonly position: DiagramPoint;
  readonly spaceId?: SpaceId;
  /** Something a visitor can see from here, e.g. "blue mural". */
  readonly landmark?: string;
}

export type EdgeKind =
  | 'corridor'
  | 'doorway'
  | 'outdoor-path'
  | 'ramp'
  | 'lift'
  | 'stairs'
  | 'escalator';

/**
 * Whether a connection can be used without steps.
 *
 * 'unknown' is a real state, not a soft "yes": it must be shown as unverified and
 * is never used by step-free routing.
 */
export type StepFreeStatus =
  /** `basis` says how the organizer knows, e.g. "Walked the ramp on 3 Feb". */
  | { readonly status: 'confirmed'; readonly basis: string }
  | { readonly status: 'not-step-free'; readonly reason?: string }
  | { readonly status: 'unknown' };

export type EdgeAvailability =
  | { readonly status: 'open' }
  | { readonly status: 'closed'; readonly reason?: string };

export interface NavigationEdge {
  readonly id: EdgeId;
  readonly from: NodeId;
  readonly to: NodeId;
  /** 'forward' permits travel only from `from` to `to`. */
  readonly direction: 'both' | 'forward';
  readonly kind: EdgeKind;
  readonly cost: TraversalCost;
  readonly availability: EdgeAvailability;
  readonly stepFree: StepFreeStatus;
  /** Bends between the endpoints, ordered from `from` to `to`. Same-level edges only. */
  readonly bends?: readonly DiagramPoint[];
  /**
   * The way a visitor faces after arriving by a level-changing edge, e.g. out of
   * the lift doors. It cannot be derived from the drawing. Level-changing edges only.
   */
  readonly exitHeading?: {
    readonly atFrom?: HeadingDegrees;
    readonly atTo?: HeadingDegrees;
  };
  /** Physical measurements. Omit when not measured; never estimate from the drawing. */
  readonly distance?: Metres;
  readonly duration?: Seconds;
  readonly landmark?: string;
}

export interface Venue {
  readonly schemaVersion: 1;
  readonly name: string;
  readonly buildings: readonly Building[];
  readonly floors: readonly Floor[];
  readonly spaces: readonly Space[];
  readonly nodes: readonly NavigationNode[];
  readonly edges: readonly NavigationEdge[];
}
