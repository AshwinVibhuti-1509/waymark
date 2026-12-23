/**
 * Stable identifiers.
 *
 * Every identifier is a string at runtime and in JSON. The brand exists only at
 * compile time, so that a DestinationId cannot be passed where a NodeId is
 * expected. Values obtained from a parsed document are already branded; use
 * `asId` when a literal is needed (tests, newly created entities).
 *
 * Format: ID_PATTERN, at most LIMITS.idLength characters. The pattern excludes
 * ":" so that derived identifiers such as SignFaceId stay unambiguous.
 */
declare const idBrand: unique symbol;
type Id<Name extends string> = string & { readonly [idBrand]: Name };

export type EventId = Id<'Event'>;
export type BuildingId = Id<'Building'>;
export type FloorId = Id<'Floor'>;
export type SpaceId = Id<'Space'>;
export type NodeId = Id<'Node'>;
export type EdgeId = Id<'Edge'>;
export type DestinationId = Id<'Destination'>;
export type ActivityId = Id<'Activity'>;
export type CheckpointId = Id<'Checkpoint'>;
export type TeamId = Id<'Team'>;
export type MemberId = Id<'Member'>;
export type NoticeId = Id<'Notice'>;

/** Derived, never authored. See `signFaceId` in core/signage. */
export type SignFaceId = Id<'SignFace'>;

export const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;

/** Brands a literal. It does not check the format; document validation does. */
export function asId<T extends Id<string>>(value: string): T {
  return value as T;
}
