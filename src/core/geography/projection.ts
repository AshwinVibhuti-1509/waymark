import type { GeoPoint, Metres } from '../../contracts';

/** Metres east and north of a reference point. */
export interface LocalPoint {
  readonly east: Metres;
  readonly north: Metres;
}

/**
 * A flat approximation of the Earth around one point. Over the few kilometres of a
 * campus its error is far below that of any phone, and it makes geometry plain.
 */
export interface Projection {
  toLocal(point: GeoPoint): LocalPoint;
  toGeo(point: LocalPoint): GeoPoint;
}

const EARTH_RADIUS: Metres = 6_371_008.8;
const RADIANS = Math.PI / 180;

export function projectionAt(center: GeoPoint): Projection {
  const perDegreeNorth = EARTH_RADIUS * RADIANS;
  const perDegreeEast = perDegreeNorth * Math.cos(center.latitude * RADIANS);
  return {
    toLocal: ({ latitude, longitude }) => ({
      east: wrap(longitude - center.longitude) * perDegreeEast,
      north: (latitude - center.latitude) * perDegreeNorth,
    }),
    toGeo: ({ east, north }) => ({
      latitude: center.latitude + north / perDegreeNorth,
      longitude: wrap(center.longitude + east / perDegreeEast),
    }),
  };
}

/** Into [-180, 180), so that a campus may lie on the date line. */
function wrap(longitude: number): number {
  return ((((longitude + 180) % 360) + 360) % 360) - 180;
}

export function distanceBetween(a: LocalPoint, b: LocalPoint): Metres {
  return Math.hypot(a.east - b.east, a.north - b.north);
}

export interface Projected {
  /** From the point to the line. */
  readonly offset: Metres;
  /** Where along the line, 0 to 1 by length. */
  readonly fraction: number;
}

/** The closest point of a line; the earliest one if several are equally close. */
export function projectOnto(line: readonly LocalPoint[], point: LocalPoint): Projected {
  const lengths = line.slice(1).map((end, i) => distanceBetween(line[i]!, end));
  const total = lengths.reduce((sum, length) => sum + length, 0);
  let best: Projected = { offset: distanceBetween(line[0]!, point), fraction: 0 };
  let walked = 0;
  lengths.forEach((length, i) => {
    if (length === 0) return;
    const a = line[i]!;
    const b = line[i + 1]!;
    const along = ((point.east - a.east) * (b.east - a.east) + (point.north - a.north) * (b.north - a.north)) / length ** 2;
    const t = Math.min(1, Math.max(0, along));
    const closest = { east: a.east + t * (b.east - a.east), north: a.north + t * (b.north - a.north) };
    const offset = distanceBetween(closest, point);
    if (offset < best.offset) best = { offset, fraction: (walked + t * length) / total };
    walked += length;
  });
  return best;
}
