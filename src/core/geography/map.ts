import type { DiagramPoint, GeoPoint, Metres, NetworkPlace } from '../../contracts';
import type { VenueModel } from '../graph';
import type { GeoModel } from './model';

/**
 * Where to draw a matched position. It follows the drawn line of the connection, so it is
 * right on any sketch, to scale or not. Prefer it to `toMap`.
 */
export function pointOnMap(model: VenueModel, place: NetworkPlace): DiagramPoint {
  if (place.kind === 'node') return model.nodes.get(place.nodeId)!.position;
  const edge = model.edges.get(place.edgeId)!;
  const line = [model.nodes.get(edge.from)!.position, ...(edge.bends ?? []), model.nodes.get(edge.to)!.position];
  const lengths = line.slice(1).map((end, i) => Math.hypot(end.x - line[i]!.x, end.y - line[i]!.y));
  let left = place.fraction * lengths.reduce((sum, length) => sum + length, 0);
  for (const [i, length] of lengths.entries()) {
    if (left <= length && length > 0) {
      const a = line[i]!;
      const b = line[i + 1]!;
      return { x: a.x + ((b.x - a.x) * left) / length, y: a.y + ((b.y - a.y) * left) / length };
    }
    left -= length;
  }
  return line.at(-1)!;
}

/** x = xEast * east + xNorth * north + x0, and the same for y. */
export interface MapTransform {
  readonly xEast: number;
  readonly xNorth: number;
  readonly x0: number;
  readonly yEast: number;
  readonly yNorth: number;
  readonly y0: number;
  /** The largest disagreement between drawing and coordinates at a node. */
  readonly worstError: Metres;
}

export type MapFit =
  | { readonly status: 'fitted'; readonly transform: MapTransform }
  /**
   * 'too-few-points' fewer than four nodes, which would fit anything
   * 'in-a-line'      the nodes do not span an area
   * 'mirrored'       the drawing is a mirror image of the ground
   * 'not-to-scale'   the drawing is a schematic; use `pointOnMap`
   */
  | { readonly status: 'failed'; readonly reason: 'too-few-points' | 'in-a-line' | 'mirrored' | 'not-to-scale' };

/** Beyond this, a point drawn at converted coordinates would mislead. */
const MAX_MAP_ERROR: Metres = 15;

/** Least-squares fit from geographic to drawing coordinates, over all outdoor nodes. */
export function fitMap(geo: GeoModel): MapFit {
  const pairs = [...geo.nodes].map(([nodeId, local]) => ({ ...local, ...geo.model.nodes.get(nodeId)!.position }));
  const n = pairs.length;
  if (n < 4) return { status: 'failed', reason: 'too-few-points' };
  const mean = (pick: (pair: (typeof pairs)[number]) => number) => pairs.reduce((sum, pair) => sum + pick(pair), 0) / n;
  const e0 = mean((p) => p.east);
  const n0 = mean((p) => p.north);
  const mx = mean((p) => p.x);
  const my = mean((p) => p.y);
  const ee = mean((p) => (p.east - e0) ** 2);
  const nn = mean((p) => (p.north - n0) ** 2);
  const en = mean((p) => (p.east - e0) * (p.north - n0));
  const determinant = ee * nn - en * en;
  if (determinant <= 1e-3 * (ee + nn) ** 2) return { status: 'failed', reason: 'in-a-line' };

  const slopes = (pick: (pair: (typeof pairs)[number]) => number) => {
    const withEast = mean((p) => (p.east - e0) * pick(p));
    const withNorth = mean((p) => (p.north - n0) * pick(p));
    return [
      (withEast * nn - withNorth * en) / determinant,
      (withNorth * ee - withEast * en) / determinant,
    ] as const;
  };
  const [xEast, xNorth] = slopes((p) => p.x - mx);
  const [yEast, yNorth] = slopes((p) => p.y - my);

  // y grows downwards, so a faithful drawing turns the plane over exactly once.
  const area = xEast * yNorth - xNorth * yEast;
  if (area > 0) return { status: 'failed', reason: 'mirrored' };
  const transform = { xEast, xNorth, x0: mx - xEast * e0 - xNorth * n0, yEast, yNorth, y0: my - yEast * e0 - yNorth * n0 };
  if (area === 0) return { status: 'failed', reason: 'not-to-scale' };

  // Each error is converted back to metres on the ground.
  const worstError = Math.max(
    ...pairs.map((p) => {
      const at = apply(transform, p);
      const dx = p.x - at.x;
      const dy = p.y - at.y;
      return Math.hypot((dx * yNorth - dy * xNorth) / area, (dy * xEast - dx * yEast) / area);
    }),
  );
  return worstError > MAX_MAP_ERROR
    ? { status: 'failed', reason: 'not-to-scale' }
    : { status: 'fitted', transform: { ...transform, worstError } };
}

export function toMap(geo: GeoModel, transform: MapTransform, point: GeoPoint): DiagramPoint {
  return apply(transform, geo.projection.toLocal(point));
}

function apply(t: Omit<MapTransform, 'worstError'>, { east, north }: { east: number; north: number }): DiagramPoint {
  return { x: t.xEast * east + t.xNorth * north + t.x0, y: t.yEast * east + t.yNorth * north + t.y0 };
}
