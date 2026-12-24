import { test, expect } from 'vitest';
import { LIMITS, type NavigationEdge, type EventConfig } from '../../src/contracts';
import { compileSignage, validateEvent } from '../../src/core';
import { project, node, edge, model } from '../fixtures/independent';

function atCapacity() {
  const { event, plan } = project();
  const { venue } = event;
  const nodes = Array.from({ length: LIMITS.nodes }, (_, i) => ({
    ...venue.nodes[0]!,
    id: node('n-' + i),
    position: { x: i, y: 0 },
  }));
  const edges = Array.from({ length: LIMITS.edges }, (_, i): NavigationEdge => {
    const stride = i < LIMITS.nodes - 1 ? 1 : i < 2 * LIMITS.nodes - 3 ? 2 : 3;
    const offset = [0, 0, LIMITS.nodes - 1, 2 * LIMITS.nodes - 3][stride]!;
    return {
      ...venue.edges[0]!,
      id: edge('e-' + i),
      from: nodes[i - offset]!.id,
      to: nodes[i - offset + stride]!.id,
    };
  });
  const data: EventConfig = {
    ...event,
    venue: { ...venue, nodes, edges },
    checkpoints: [{ ...event.checkpoints[0]!, nodeId: nodes[0]!.id }],
    destinations: [{ ...event.destinations[3]!, nodeId: nodes.at(-1)!.id }],
  };
  return {
    data,
    plan: { ...plan, checkpointIds: [data.checkpoints[0]!.id], destinationIds: [data.destinations[0]!.id] },
  };
}
test('capacity fixture valid at both graph limits', () => {
  expect(validateEvent(atCapacity().data).filter((i) => i.severity === 'error')).toEqual([]);
});
test('production compile at graph limits, one journey per profile', () => {
  const { data, plan } = atCapacity();
  const graph = model(data);
  const start = performance.now();
  const spec = compileSignage(graph, plan);
  console.info('Graph limit compilation (Node ms)', performance.now() - start);
  expect(spec.unsigned).toEqual([]);
  expect(spec.faces.length).toBeGreaterThan(1);
}, 30000);
