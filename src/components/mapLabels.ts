/**
 * Places names on the campus map so that they stay readable at every zoom and never overlap.
 *
 * A name is drawn at its design size, or larger where that would be too small on the screen. When two
 * names no longer fit side by side, the less important one waits until the visitor zooms in.
 */
import type { DiagramPoint } from '../contracts';

export interface LabelRequest {
  readonly id: string;
  readonly lines: readonly string[];
  /** Font size in map units when there is room. */
  readonly size: number;
  /** Centres to try, best first. `lift` moves a name clear of its marker, in units of its height. */
  readonly spots: readonly { readonly at: DiagramPoint; readonly lift?: -1 | 1; readonly gap?: number }[];
  /** Lower comes first. */
  readonly rank: number;
  /** Shown even where it covers another name: the place the visitor has chosen. */
  readonly always?: boolean;
}

export interface Box {
  readonly minX: number;
  readonly minY: number;
  readonly maxX: number;
  readonly maxY: number;
}

export interface PlacedLabel {
  readonly id: string;
  readonly lines: readonly string[];
  readonly size: number;
  readonly lineHeight: number;
  readonly at: DiagramPoint;
  readonly box: Box;
}

/** Width of an average bold capital with its spacing, as a share of the font size. */
const CAPITAL = 0.76;

/** Width of one line in map units, at the size `placeLabels` will give it. */
export function labelWidth(line: string, size: number, scale: number, minPixels: number): number {
  return line.length * Math.max(size, minPixels / scale) * CAPITAL;
}

function overlaps(a: Box, b: Box): boolean {
  return a.minX < b.maxX && b.minX < a.maxX && a.minY < b.maxY && b.minY < a.maxY;
}

/** `scale` is screen pixels per map unit, `minPixels` the smallest font size allowed on the screen. */
export function placeLabels(
  requests: readonly LabelRequest[],
  obstacles: readonly (Box & { readonly owner?: string })[],
  scale: number,
  minPixels: number,
): readonly PlacedLabel[] {
  const placed: PlacedLabel[] = [];
  const order = [...requests].sort(
    (a, b) => Number(b.always ?? false) - Number(a.always ?? false) || a.rank - b.rank || (a.id < b.id ? -1 : 1),
  );
  for (const request of order) {
    const size = Math.max(request.size, minPixels / scale);
    const lineHeight = size * 1.16;
    const width = Math.max(...request.lines.map((line) => labelWidth(line, request.size, scale, minPixels)));
    const height = request.lines.length * lineHeight;
    const options = request.spots.map(({ at, lift = 0, gap = 0 }): PlacedLabel => {
      const y = at.y + lift * (gap + height / 2);
      return {
        id: request.id,
        lines: request.lines,
        size,
        lineHeight,
        at: { x: at.x, y },
        box: { minX: at.x - width / 2, maxX: at.x + width / 2, minY: y - height / 2, maxY: y + height / 2 },
      };
    });
    const free = options.find(
      ({ box }) =>
        !placed.some((other) => overlaps(box, other.box)) &&
        !obstacles.some((obstacle) => obstacle.owner !== request.id && overlaps(box, obstacle)),
    );
    const chosen = free ?? (request.always ? options[0] : undefined);
    if (chosen) placed.push(chosen);
  }
  return placed;
}
