/**
 * Units and coordinate conventions. See docs/CONTRACTS.md, section 2.
 */

/**
 * A position in the venue drawing, in diagram units.
 *
 * All floors and all buildings of a venue share ONE x/y system: origin top-left,
 * x increases to the right, y increases downwards (as in SVG). A point on floor 2
 * directly above a point on floor 1 has the same x and y.
 *
 * Diagram units are not metres. Never derive a distance or a time from them.
 */
export interface DiagramPoint {
  readonly x: number;
  readonly y: number;
}

/**
 * Direction in the drawing, in degrees: 0 = up, 90 = right, 180 = down, 270 = left.
 * Range [0, 360). This is a diagram direction, not a compass bearing.
 */
export type HeadingDegrees = number;

/** Physical length measured or supplied by the organizer. */
export type Metres = number;

/** Physical duration measured or supplied by the organizer. */
export type Seconds = number;

/**
 * Dimensionless routing weight: an integer from 1 to LIMITS.edgeCost.
 * Integers keep sums exact, which makes tie-breaking deterministic.
 */
export type TraversalCost = number;

/** ISO 8601 date-time with an explicit offset, e.g. 2027-02-12T09:00:00+05:30. */
export type IsoDateTime = string;

/** A change of direction relative to the way the visitor is currently facing. */
export type RelativeTurn =
  | 'straight'
  | 'slight-left'
  | 'left'
  | 'sharp-left'
  | 'slight-right'
  | 'right'
  | 'sharp-right'
  | 'u-turn';
