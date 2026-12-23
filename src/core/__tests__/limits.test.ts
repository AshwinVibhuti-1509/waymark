import { expect, it } from 'vitest';
import { LIMITS, type EdgeId } from '../../contracts';
import { applyVenueChanges, assessDisruption, checkCoverage, compileSignage } from '../index';
import { randomEvent } from './random-venue';
import { model } from './sketch';

/** Generous bounds that catch a change in complexity, not a slow machine. */
it('handles the largest permitted venue', { timeout: 30_000 }, () => {
  const random = randomEvent(1, LIMITS.nodes, LIMITS.edges);
  const event = {
    ...random,
    checkpoints: random.checkpoints.slice(0, LIMITS.checkpoints),
    destinations: random.destinations.slice(0, LIMITS.destinations),
  };
  const plan = {
    checkpointIds: event.checkpoints.map((checkpoint) => checkpoint.id),
    destinationIds: event.destinations.map((destination) => destination.id),
    profiles: ['standard', 'step-free'] as const,
    overrides: [],
  };
  const time = <T>(label: string, limit: number, action: () => T): T => {
    const start = performance.now();
    const result = action();
    const elapsed = performance.now() - start;
    console.info(`${label}: ${Math.round(elapsed)} ms`);
    expect(elapsed, label).toBeLessThan(limit);
    return result;
  };

  const venue = time('build model', 2_000, () => model(event));
  const signage = time('compile', 8_000, () => compileSignage(venue, plan));
  const coverage = time('coverage', 8_000, () => checkCoverage(venue, signage, plan));
  expect(coverage.failedCount).toBe(signage.unsigned.length);

  const closed = applyVenueChanges(event, [{ kind: 'close-edge', edgeId: 'e1' as EdgeId }]);
  if (!closed.ok) throw new Error('expected the closure to apply');
  const after = model(closed.value);
  time('disruption', 12_000, () => assessDisruption({ model: venue, plan }, { model: after, plan }));
});
