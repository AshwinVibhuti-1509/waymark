import type { DataOrigin } from './event';
import type { EdgeId, EventId, NodeId } from './ids';
import type { Metres } from './units';

/*
 * SOURCE DATA, PUBLIC, OPTIONAL. Where the outdoor part of a venue lies on the Earth.
 *
 * It is a document of its own because event files reject unknown fields: an app that
 * knows nothing about coordinates still opens the event. Everything except position
 * matching works without it. It describes places, never people.
 */

/** WGS 84, in degrees: what phones and map services report. */
export interface GeoPoint {
  readonly latitude: number;
  readonly longitude: number;
}

/** Only verified coordinates are ever used to say where a visitor is. */
export type CoordinateVerification =
  /** `basis` says how it is known, e.g. "Averaged phone fix at the door, 3 Feb". */
  | { readonly status: 'verified'; readonly basis: string }
  | { readonly status: 'unverified' };

export interface NodeCoordinates {
  readonly nodeId: NodeId;
  readonly position: GeoPoint;
  /** How far the recorded point may be from the real one. */
  readonly accuracy: Metres;
  readonly verification: CoordinateVerification;
}

/** The course of a connection that is not straight, ordered from `from` to `to`. */
export interface EdgeCourse {
  readonly edgeId: EdgeId;
  readonly bends: readonly GeoPoint[];
}

export interface GeographyDocument {
  readonly format: 'waymark.geography';
  readonly schemaVersion: 1;
  readonly eventId: EventId;
  readonly origin: DataOrigin;
  readonly nodes: readonly NodeCoordinates[];
  readonly edges: readonly EdgeCourse[];
}
