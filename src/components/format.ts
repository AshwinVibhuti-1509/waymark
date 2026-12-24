import type { DiagramPoint, NavigationEdge, NavigationNode } from '../contracts';
import { headingBetween } from '../core';

export function edgePolyline(edge: NavigationEdge, from: NavigationNode, to: NavigationNode): readonly DiagramPoint[] {
  return [from.position, ...(edge.bends ?? []), to.position];
}

export function polylineMidpoint(points: readonly DiagramPoint[]): {
  readonly point: DiagramPoint;
  readonly heading: number | null;
} {
  if (points.length === 0) return { point: { x: 0, y: 0 }, heading: null };
  if (points.length === 1) return { point: points[0]!, heading: null };
  let total = 0;
  const lengths: number[] = [];
  for (let i = 1; i < points.length; i += 1) {
    const a = points[i - 1]!;
    const b = points[i]!;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    lengths.push(len);
    total += len;
  }
  if (total === 0) return { point: points[0]!, heading: null };
  let target = total / 2;
  for (let i = 0; i < lengths.length; i += 1) {
    const segLen = lengths[i]!;
    if (target <= segLen || i === lengths.length - 1) {
      const a = points[i]!;
      const b = points[i + 1]!;
      const t = segLen > 0 ? Math.max(0, Math.min(1, target / segLen)) : 0;
      return {
        point: { x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t },
        heading: headingBetween(a, b),
      };
    }
    target -= segLen;
  }
  return { point: points[0]!, heading: null };
}

export function polylineLength(points: readonly DiagramPoint[]): number {
  let len = 0;
  for (let i = 1; i < points.length; i += 1) {
    len += Math.hypot(points[i]!.x - points[i - 1]!.x, points[i]!.y - points[i - 1]!.y);
  }
  return len;
}

export function formatDistance(metres: number): string {
  const rounded = Math.round(metres * 10) / 10;
  return Number.isInteger(rounded) ? `${rounded} m` : `${rounded.toFixed(1)} m`;
}

export function formatTimeShort(iso: string, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-IN', {
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone,
    }).format(new Date(iso));
  } catch {
    return iso.slice(11, 16);
  }
}

export function formatDateTimeShort(iso: string, timeZone: string): string {
  try {
    return new Intl.DateTimeFormat('en-IN', {
      day: '2-digit',
      month: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
      timeZone,
    }).format(new Date(iso));
  } catch {
    return iso;
  }
}

export function downloadTextFile(filename: string, text: string, mime = 'application/json') {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  URL.revokeObjectURL(url);
}
