import { expect, it } from 'vitest';
import { MinHeap } from '../routing/heap';
import { randomSource } from './random-venue';

// A disordered queue would still give correct routes, only slowly, so test it directly.
it('returns entries in order of priority', () => {
  const random = randomSource(1);
  for (let size = 0; size <= 40; size += 1) {
    const heap = new MinHeap<number>();
    const values = Array.from({ length: size }, () => Math.floor(random() * 30));
    for (const value of values) heap.push(value, value);
    const popped = Array.from({ length: size }, () => heap.pop()?.value);
    expect(popped).toEqual(values.toSorted((a, b) => a - b));
    expect(heap.pop()).toBeUndefined();
  }
});
