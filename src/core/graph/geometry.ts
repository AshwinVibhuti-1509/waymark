import type {
  DiagramPoint,
  HeadingDegrees,
  NavigationEdge,
  NavigationNode,
  NodeId,
  RelativeTurn,
} from '../../contracts';

/** Direction from one point to another, or null if they coincide. */
export function headingBetween(from: DiagramPoint, to: DiagramPoint): HeadingDegrees | null {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  if (dx === 0 && dy === 0) return null;
  // y grows downwards, so "up" is -dy.
  return normalizeHeading((Math.atan2(dx, -dy) * 180) / Math.PI);
}

export function normalizeHeading(degrees: number): HeadingDegrees {
  const wrapped = ((degrees % 360) + 360) % 360;
  return wrapped === 360 ? 0 : wrapped;
}

/**
 * The turn from `facing` to `heading`. With d the signed difference in (-180, 180],
 * positive clockwise: |d| <= 20 straight, <= 60 slight, <= 120 plain, < 160 sharp,
 * otherwise a u-turn.
 */
export function relativeTurn(facing: HeadingDegrees, heading: HeadingDegrees): RelativeTurn {
  const clockwise = normalizeHeading(heading - facing);
  const delta = clockwise > 180 ? clockwise - 360 : clockwise;
  // Rounding absorbs floating-point noise at the thresholds.
  const size = Math.round(Math.abs(delta) * 1e6) / 1e6;
  if (size <= 20) return 'straight';
  if (size >= 160) return 'u-turn';
  const right = delta > 0;
  if (size <= 60) return right ? 'slight-right' : 'slight-left';
  if (size <= 120) return right ? 'right' : 'left';
  return right ? 'sharp-right' : 'sharp-left';
}

export interface EdgeHeadings {
  /** The way a visitor faces when setting off; null for level-changing edges. */
  readonly departure: HeadingDegrees | null;
  /** The way a visitor faces on arrival; for level-changing edges, the exit heading if given. */
  readonly arrival: HeadingDegrees | null;
}

/**
 * Headings for travelling `edge` starting at `startNodeId`, following its bends.
 * `from` and `to` are the edge's own endpoint nodes, in the edge's own order.
 */
export function edgeHeadings(
  edge: NavigationEdge,
  from: NavigationNode,
  to: NavigationNode,
  startNodeId: NodeId,
  changesLevel: boolean,
): EdgeHeadings {
  const forward = startNodeId === edge.from;
  if (changesLevel) {
    const exit = forward ? edge.exitHeading?.atTo : edge.exitHeading?.atFrom;
    return { departure: null, arrival: exit ?? null };
  }
  const line = [from.position, ...(edge.bends ?? []), to.position];
  if (!forward) line.reverse();
  const segments: HeadingDegrees[] = [];
  for (let i = 1; i < line.length; i += 1) {
    const heading = headingBetween(line[i - 1]!, line[i]!);
    if (heading !== null) segments.push(heading);
  }
  return { departure: segments[0] ?? null, arrival: segments.at(-1) ?? null };
}
