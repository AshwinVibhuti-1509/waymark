import { expect, it } from 'vitest';
import { LIMITS, type EdgeId } from '../../contracts';
import { applyVenueChanges, assessDisruption, checkCoverage, compileSignage, findAlternatives } from '../index';
import { randomEvent } from './random-venue';
import { model } from './sketch';

/** Prints how long each step took. It asserts no times, because they depend on the machine. */
it('handles the largest permitted venue', { timeout: 120_000 }, () => {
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
  const time = <T>(label: string, action: () => T): T => {
    const start = performance.now();
    const result = action();
    console.info(`${label}: ${Math.round(performance.now() - start)} ms`);
    return result;
  };

  const venue = time('build model', () => model(event));
  const signage = time('compile', () => compileSignage(venue, plan));
  const coverage = time('coverage', () => checkCoverage(venue, signage, plan));
  expect(coverage.failedCount).toBe(signage.unsigned.length);

  const alternatives = time('alternatives', () =>
    findAlternatives(venue, {
      origin: { kind: 'checkpoint', checkpointId: plan.checkpointIds[0]! },
      destinationId: plan.destinationIds.at(-1)!,
      constraints: { profile: 'standard' },
    }),
  );
  expect(alternatives.status).toBe('found');

  const closed = applyVenueChanges(event, [{ kind: 'close-edge', edgeId: 'e1' as EdgeId }]);
  if (!closed.ok) throw new Error('expected the closure to apply');
  const after = model(closed.value);
  const report = time('disruption', () => assessDisruption({ model: venue, plan }, { model: after, plan }));
  expect(report.before).toEqual(signage);
});
