import type { GeoPoint } from './geography';
import type { EdgeId, NodeId } from './ids';
import type { MeasuredTotal, RouteAlreadyThere, RouteFailureReason, RouteFound, RouteResult, RouteStep } from './routing';
import type { Metres } from './units';

/*
 * COMPUTED DATA, ON THE ATTENDEE'S OWN DEVICE. No document format has a field for any of
 * this, on purpose: positions and progress must not be saved, published or sent.
 */

/* ---- Alternative routes ---- */

export type AlternativesResult =
  | {
      readonly status: 'found';
      /** Cheapest first. The first is exactly what `findRoute` returns. */
      readonly routes: readonly RouteFound[];
      /** false if the search stopped at its limit, so further alternatives may exist. */
      readonly complete: boolean;
    }
  | Exclude<RouteResult, RouteFound>;

/* ---- Position ---- */

/** One reading of the device's own location. */
export interface PositionFix {
  readonly position: GeoPoint;
  /** Radius in metres that contains the true position with 95% confidence, as browsers report it. */
  readonly accuracy: Metres;
  /** Milliseconds since 1970, as in GeolocationPosition.timestamp. */
  readonly takenAt: number;
}

/** A place on the network of connections. */
export type NetworkPlace =
  | {
      readonly kind: 'node';
      readonly nodeId: NodeId;
      /** How far away the visitor may be. Set by `matchPosition`; absent if somebody confirmed the place. */
      readonly within?: Metres;
    }
  /** `fraction` runs from 0 at the edge's `from` to 1 at its `to`. */
  | { readonly kind: 'edge'; readonly edgeId: EdgeId; readonly fraction: number };

export type UnreliableFix =
  /** Not a position at all, or from the future. */
  | { readonly code: 'invalid' }
  | { readonly code: 'stale' }
  | { readonly code: 'inaccurate' };

export type PositionMatch =
  | {
      readonly status: 'matched';
      readonly place: NetworkPlace;
      readonly offset: Metres;
      /** From this time on (milliseconds since 1970) the match is stale and must not be used. */
      readonly expiresAt: number;
    }
  | {
      readonly status: 'rejected';
      readonly reason:
        | UnreliableFix
        /** Too far from every known path. */
        | { readonly code: 'off-network' }
        /** Several places fit. `nodeIds` are the ends of those paths, nearest first: offer them as a choice. */
        | { readonly code: 'ambiguous'; readonly nodeIds: readonly NodeId[] };
    };

/**
 * What `findRouteFrom` returns. `route` starts at the END of the visitor's path, so with a
 * `lead` it leaves out metres still to walk, and 'already-there' does not mean arrival.
 * Prefer `WalkFromPosition`, which has neither problem.
 */
export type RouteFromPosition =
  | {
      readonly status: 'found';
      /** The rest of the path the visitor stands on; null if they stand at a node. */
      readonly lead: { readonly edgeId: EdgeId; readonly toNodeId: NodeId; readonly text: string } | null;
      readonly route: RouteFound | RouteAlreadyThere;
    }
  | { readonly status: 'failed'; readonly reason: RouteFailureReason };

/** The connection a visitor stands on, and the end they should walk to. */
export interface Lead {
  readonly edgeId: EdgeId;
  readonly toNodeId: NodeId;
  readonly text: string;
}

/**
 * A walk from where the visitor stands. If they stand on a connection, that connection is
 * the first of the route, `progress` starts part-way along it, and the route's distance
 * and duration count only what is left of it. Its `totalCost` counts it in full.
 */
export interface PositionedRoute {
  readonly route: RouteFound;
  /** Pass this to `updateProgress` and `guidance`, not a new `startProgress()`. */
  readonly progress: RouteProgress;
}

/** Why there is nothing to walk, or no way. */
export type NoWalkFromPosition =
  /** The visitor is at the destination's node. */
  | { readonly status: 'already-there'; readonly nodeId: NodeId }
  /** The destination is the closest place, but may be `within` metres away. Ask; do not announce arrival. */
  | { readonly status: 'near-destination'; readonly nodeId: NodeId; readonly within: Metres }
  | { readonly status: 'failed'; readonly reason: RouteFailureReason };

export type WalkFromPosition =
  | ({
      readonly status: 'found';
      /** null if the visitor stands at a node. Its text is also the route's first step. */
      readonly lead: Lead | null;
    } & PositionedRoute)
  | NoWalkFromPosition;

export type AlternativesFromPosition =
  | {
      readonly status: 'found';
      /** The first is what `findWalkFrom` returns. All leave by the same end of the connection. */
      readonly routes: readonly PositionedRoute[];
      readonly complete: boolean;
    }
  | NoWalkFromPosition;

/* ---- Progress along a route ---- */

export type ProgressStatus =
  | 'on-route'
  /** On the last connection and possibly there; the fix is too coarse to tell. */
  | 'arriving'
  /** Final: stays until a new route is started. */
  | 'arrived'
  /** Nothing reliable can be said now. The last known place on the route is kept. */
  | 'uncertain'
  | 'off-route';

export interface RouteProgress {
  readonly status: ProgressStatus;
  /** Why, when the status is 'uncertain'. */
  readonly reason: UnreliableFix['code'] | 'indoors' | 'away-from-route' | 'ambiguous' | null;
  /** Index into the route's `edgeIds` of the connection being walked. */
  readonly leg: number;
  /** How much of that connection is behind the visitor, 0 to 1 in walking direction. */
  readonly fraction: number;
  /** Reliable fixes in a row that were away from the route. */
  readonly deviations: number;
  /** Known only when the visitor confirmed being at a node that is not on the route. */
  readonly offRouteNodeId: NodeId | null;
  /** Fixes taken at or before this time are ignored: a newer fix or a confirmation has replaced them. */
  readonly lastFixAt: number | null;
}

export type ProgressEvent =
  /** `now` in milliseconds since 1970. */
  | { readonly kind: 'position'; readonly fix: PositionFix; readonly now: number }
  /** A scanned checkpoint, or the visitor saying "I am here". Works without any coordinates. */
  | {
      readonly kind: 'confirmed-at';
      readonly nodeId: NodeId;
      /** Pass it whenever positions are in use, or an older fix that arrives late undoes the confirmation. */
      readonly now?: number;
    };

export interface Guidance {
  /** What the visitor is doing now. */
  readonly current: RouteStep;
  /** What comes at the end of the current connection; null after arrival. */
  readonly next: RouteStep | null;
  /** To the end of the current connection; null if it was not measured. */
  readonly distanceToNext: Metres | null;
  readonly remaining: MeasuredTotal<Metres>;
}
