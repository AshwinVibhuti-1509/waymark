import { existsSync, readFileSync } from 'node:fs';
import { describe, expect, it, vi } from 'vitest';
import type { CoverageResult, EventConfig, SignageSpecification, SignagePlan } from '../../contracts';
import {
  applyVenueChanges,
  assessDisruption,
  buildVenueModel,
  checkCoverage,
  compileSignage,
  findRoute,
  onwardOptions,
  parseProject,
  relativeTurn,
  signFaceId,
  type VenueModel,
} from '../index';
import { randomEvent } from './random-venue';

// Thousands of cases: seconds on a slow or busy computer, where the default limit is 5.
vi.setConfig({ testTimeout: 60_000 });

/*
 * What docs/CONTRACTS.md promises about every result, whatever the venue. To check
 * another project: CONFORMANCE_PROJECT=path npx vitest run conformance
 */

const names = ['n0', 'n1', 'n2', 'n3', 'n4'];
const venues: [name: string, event: EventConfig, plan: SignagePlan][] = [
  'examples/sample-project.json',
  'tests/fixtures/minimal-project.json',
  ...(process.env.CONFORMANCE_PROJECT ? [process.env.CONFORMANCE_PROJECT] : []),
].map((file) => {
  if (!existsSync(file)) throw new Error(`${file} does not exist`);
  const parsed = parseProject(readFileSync(file, 'utf8'));
  if (!parsed.ok) throw new Error(`${file}: ${JSON.stringify(parsed.issues)}`);
  return [file, parsed.document.event, parsed.document.plan];
});
for (let seed = 101; seed <= 110; seed += 1) {
  const event = randomEvent(seed, 12, 24);
  venues.push([
    `random venue ${seed}`,
    event,
    {
      checkpointIds: event.checkpoints.filter((c) => names.includes(c.nodeId)).map((c) => c.id),
      destinationIds: event.destinations.map((d) => d.id),
      profiles: ['standard', 'step-free'],
      overrides: [],
    },
  ]);
}

function deepFreeze<T>(value: T): T {
  if (typeof value === 'object' && value !== null && !Object.isFrozen(value)) {
    Object.freeze(value);
    Object.values(value).forEach(deepFreeze);
  }
  return value;
}

describe.each(venues)('%s', (_name, event, plan) => {
  // Frozen input makes any attempt to modify it throw.
  deepFreeze(event);
  deepFreeze(plan);
  const built = buildVenueModel(event);
  if (!built.ok) throw new Error(JSON.stringify(built.issues));
  const model: VenueModel = built.value;
  const signage: SignageSpecification = deepFreeze(compileSignage(model, plan));
  const coverage: CoverageResult = checkCoverage(model, signage, plan);

  it('routes', () => {
    for (const checkpointId of plan.checkpointIds) {
      for (const destinationId of plan.destinationIds) {
        for (const profile of plan.profiles) {
          const query = { origin: { kind: 'checkpoint', checkpointId }, destinationId, constraints: { profile } } as const;
          const route = findRoute(model, query);
          expect(route.query).toEqual(query);
          if (route.status !== 'found') continue;

          expect(route.nodeIds).toHaveLength(route.edgeIds.length + 1);
          expect(new Set(route.nodeIds).size).toBe(route.nodeIds.length);
          expect(route.nodeIds.at(-1)).toBe(model.destinations.get(destinationId)!.nodeId);
          expect(route.totalCost).toBe(route.edgeIds.reduce((sum, id) => sum + model.edges.get(id)!.cost, 0));
          expect(route.steps.map((step) => step.kind)).toEqual([...route.edgeIds.map(() => 'move'), 'arrive']);
          for (const [i, step] of route.steps.entries()) {
            expect(step.nodeId).toBe(route.nodeIds[i]);
            expect(step.text).toMatch(/^[A-Z].*\.$/);
            if (step.kind !== 'move') continue;
            const edge = model.edges.get(step.edgeId)!;
            expect([step.edgeId, step.toNodeId]).toEqual([route.edgeIds[i], route.nodeIds[i + 1]]);
            expect(edge.availability.status).toBe('open');
            if (profile === 'step-free') expect(edge.stepFree.status).toBe('confirmed');
            if (step.transition) expect([step.turn, step.heading]).toEqual([null, null]);
          }
        }
      }
    }
  });

  it('signs', () => {
    const ids = signage.faces.map((face) => face.id);
    expect(ids).toEqual([...new Set(ids)].sort());
    for (const face of signage.faces) {
      expect(face.id).toBe(signFaceId(face.nodeId, face.approach));
      expect(face.checkpointId).toBe(face.approach.kind === 'checkpoint' ? face.approach.checkpointId : null);
      expect(face.directions.length).toBeGreaterThan(0);
      const edges = face.directions.map((direction) => direction.outgoingEdgeId);
      expect(edges).toEqual([...new Set(edges)].sort());
      for (const { turn, heading, items } of face.directions) {
        expect(turn).toBe(face.facing !== null && heading !== null ? relativeTurn(face.facing, heading) : null);
        expect(items.length).toBeGreaterThan(0);
        for (const item of items) expect(item.label).toBe(model.destinations.get(item.destinationId)!.name);
      }
    }
  });

  it('coverage', () => {
    expect(coverage.walks).toHaveLength(plan.checkpointIds.length * plan.destinationIds.length * plan.profiles.length);
    expect(coverage.arrivedCount + coverage.failedCount).toBe(coverage.walks.length);
    for (const walk of coverage.walks) {
      for (const step of walk.steps) {
        expect(step.signFaceId === null).toBe(step.basis === 'only-way');
        if (step.basis === 'only-way') expect(onwardOptions(model, step.nodeId, step.approach)).toHaveLength(1);
      }
    }
    // Exactly the journeys without a route fail.
    if (plan.overrides.length === 0) expect(coverage.failedCount).toBe(signage.unsigned.length);
  });

  it('every closure, with results that are plain data and repeat exactly', () => {
    for (const edge of event.venue.edges) {
      const changed = applyVenueChanges(event, [{ kind: 'close-edge', edgeId: edge.id }]);
      if (!changed.ok) throw new Error(JSON.stringify(changed.issues));
      const after = buildVenueModel(changed.value);
      if (!after.ok) throw new Error(JSON.stringify(after.issues));
      const assess = () => assessDisruption({ model, plan }, { model: after.value, plan });
      const report = assess();
      expect(report.before).toEqual(signage);
      expect(JSON.parse(JSON.stringify(report))).toStrictEqual(report);
      expect(assess()).toStrictEqual(report);
      if (edge.availability.status === 'closed') expect(report.journeys).toEqual([]);
    }
    expect(JSON.parse(JSON.stringify(coverage))).toStrictEqual(coverage);
  });
});
