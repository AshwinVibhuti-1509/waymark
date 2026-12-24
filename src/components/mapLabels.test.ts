import { describe, expect, it } from 'vitest';
import { placeLabels, type LabelRequest } from './mapLabels';

const at = (id: string, x: number, y: number, rank = 1, more: Partial<LabelRequest> = {}): LabelRequest => ({
  id,
  lines: [id.toUpperCase()],
  size: 8,
  spots: [{ at: { x, y } }],
  rank,
  ...more,
});
const ids = (labels: readonly { id: string }[]) => labels.map((label) => label.id).sort();

describe('placeLabels', () => {
  it('keeps the design size where it is readable and enlarges it where it is not', () => {
    expect(placeLabels([at('one', 0, 0)], [], 2, 10)[0]!.size).toBe(8);
    expect(placeLabels([at('one', 0, 0)], [], 0.5, 10)[0]!.size).toBe(20);
  });

  it('never lets two names overlap, and prefers the more important one', () => {
    const crowd = [at('minor', 0, 0, 3), at('major', 10, 2, 0), at('far', 300, 0, 3)];
    expect(ids(placeLabels(crowd, [], 0.5, 10))).toEqual(['far', 'major']);
  });

  it('shows more names after zooming in', () => {
    const pair = [at('east', 0, 0), at('west', 60, 0)];
    expect(placeLabels(pair, [], 0.4, 10)).toHaveLength(1);
    expect(placeLabels(pair, [], 1.5, 10)).toHaveLength(2);
  });

  it('always shows the chosen place and gives it the space', () => {
    const crowd = [at('major', 0, 0, 0), at('chosen', 5, 0, 9, { always: true })];
    expect(ids(placeLabels(crowd, [], 0.5, 10))).toEqual(['chosen']);
  });

  it('moves a name to the other side of its marker when something is in the way', () => {
    const marker = { owner: 'gate', minX: -5, maxX: 5, minY: -5, maxY: 5 };
    const wall = { minX: -50, maxX: 50, minY: 6, maxY: 30 };
    const gate = at('gate', 0, 0, 1, { spots: [{ at: { x: 0, y: 0 }, lift: 1, gap: 7 }, { at: { x: 0, y: 0 }, lift: -1, gap: 7 }] });
    expect(placeLabels([gate], [marker, wall], 1, 10)[0]!.at.y).toBeLessThan(0);
  });

  it('does not depend on the order of the places', () => {
    const crowd = [at('b', 0, 0), at('a', 5, 0), at('c', 200, 0)];
    expect(placeLabels([...crowd].reverse(), [], 0.5, 10)).toEqual(placeLabels(crowd, [], 0.5, 10));
  });
});
