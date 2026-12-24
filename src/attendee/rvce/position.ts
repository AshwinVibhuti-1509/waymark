/**
 * Where a phone's reading lies on the campus plan. The plan is drawn from OpenStreetMap in the
 * same coordinates that phones report, so the conversion itself is exact. The reading is not: it is
 * off by several metres outdoors and more beside buildings, and nobody has compared it with the plan
 * on site. It may therefore be shown, with its uncertainty, but it must not steer anyone: no snapping to
 * paths, no progress along a route, no arrival.
 */
import type { DiagramPoint, GeoPoint, PositionFix } from '../../contracts';
import { RVCE_OSM_GEOMETRY } from './rvce-osm-campus';

const RADIANS = Math.PI / 180;
const METRES_PER_DEGREE = 6_371_008.8 * RADIANS;
/** Beyond this the circle covers several buildings and says too little. */
const COARSEST = 50;
/** Phones sometimes claim more precision than they can have outdoors. */
const FINEST = 5;
const FRESH_MS = 30_000;
/** How far outside the drawing someone still counts as being on campus, in metres. */
const MARGIN = 30;

/** The same calculation as in examples/campus/rvce-confirmed/build.mjs. */
export function toPlan({ latitude, longitude }: GeoPoint): DiagramPoint {
  const { plan } = RVCE_OSM_GEOMETRY;
  const east = (longitude - plan.longitude) * METRES_PER_DEGREE * Math.cos(plan.latitude * RADIANS);
  const north = (latitude - plan.latitude) * METRES_PER_DEGREE;
  return {
    x: (east * plan.cos - north * plan.sin - plan.left) * plan.unitsPerMetre,
    y: (-(east * plan.sin + north * plan.cos) - plan.top) * plan.unitsPerMetre,
  };
}

export type Here =
  | { readonly status: 'shown'; readonly at: DiagramPoint; readonly radius: number; readonly metres: number; readonly old: boolean }
  | { readonly status: 'too-coarse'; readonly metres: number }
  | { readonly status: 'elsewhere' };

export function hereOnPlan(fix: PositionFix, now: number): Here {
  const metres = Math.max(FINEST, Math.round(fix.accuracy));
  if (!(fix.accuracy <= COARSEST)) return { status: 'too-coarse', metres };
  const at = toPlan(fix.position);
  const { plan, viewBox } = RVCE_OSM_GEOMETRY;
  const edge = MARGIN * plan.unitsPerMetre;
  if (!(at.x >= -edge && at.y >= -edge && at.x <= viewBox.width + edge && at.y <= viewBox.height + edge)) return { status: 'elsewhere' };
  return { status: 'shown', at, radius: metres * plan.unitsPerMetre, metres, old: now - fix.takenAt > FRESH_MS };
}
