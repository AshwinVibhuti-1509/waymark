import type { EventConfig } from '../../contracts';
import { sketchEvent, type EdgeSketch, type NodeSketch } from './sketch';

/** mulberry32: a small seeded generator, so that a failing case can be repeated. */
export function randomSource(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffled<T>(items: readonly T[], random: () => number): T[] {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [result[i], result[j]] = [result[j]!, result[i]!];
  }
  return result;
}

/** Random graph with parallel, one-way, closed and level-changing edges. Low costs make ties common. */
export function randomEvent(seed: number, nodeCount: number, edgeCount: number): EventConfig {
  const random = randomSource(seed);
  const pick = <T>(items: readonly T[]): T => items[Math.floor(random() * items.length)]!;
  const nodes: Record<string, NodeSketch[string]> = {};
  for (let i = 0; i < nodeCount; i += 1) {
    nodes[`n${i}`] = [Math.floor(random() * 50) * 10, Math.floor(random() * 50) * 10, random() < 0.3 ? 1 : 0];
  }
  const names = Object.keys(nodes);
  const edges: EdgeSketch[] = [];
  for (let i = 0; i < edgeCount; i += 1) {
    const from = pick(names);
    const to = pick(names.filter((name) => name !== from));
    const changesLevel = nodes[from]![2] !== nodes[to]![2];
    const kind = changesLevel ? pick(['stairs', 'lift'] as const) : 'corridor';
    edges.push([
      `e${i}`,
      from,
      to,
      {
        kind,
        cost: 1 + Math.floor(random() * 4),
        direction: random() < 0.2 ? 'forward' : 'both',
        availability: { status: random() < 0.15 ? 'closed' : 'open' },
        stepFree:
          kind === 'stairs'
            ? { status: 'not-step-free' }
            : pick([{ status: 'confirmed', basis: 'test' }, { status: 'confirmed', basis: 'test' }, { status: 'unknown' }] as const),
      },
    ]);
  }
  return sketchEvent(nodes, shuffled(edges, random));
}
