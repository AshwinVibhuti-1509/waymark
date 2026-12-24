import {
  asId,
  type CheckpointId,
  type DestinationId,
  type EdgeId,
  type EventConfig,
  type EventId,
  type FloorId,
  type NavigationEdge,
  type NodeId,
  type RouteProfile,
  type RouteQuery,
  type SignagePlan,
  type SignOverride,
} from '../../contracts';
import { buildVenueModel, type VenueModel } from '../index';

/* Compact venues for tests. Every node N gets a destination "to-N" and a checkpoint
 * "at-N" facing up. The third coordinate is the level. */

export type NodeSketch = Record<string, readonly [x: number, y: number, level?: number]>;
export type EdgeSketch = readonly [
  id: string,
  from: string,
  to: string,
  extra?: Partial<Omit<NavigationEdge, 'id' | 'from' | 'to'>>,
];

export const confirmed = { stepFree: { status: 'confirmed', basis: 'test' } } as const;
export const steps = { stepFree: { status: 'not-step-free' } } as const;
export const closed = { availability: { status: 'closed' } } as const;
export const oneWay = { direction: 'forward' } as const;

export function sketchEvent(nodes: NodeSketch, edges: readonly EdgeSketch[]): EventConfig {
  const names = Object.keys(nodes);
  const levels = [...new Set(names.map((name) => nodes[name]![2] ?? 0))];
  return {
    schemaVersion: 1,
    id: asId<EventId>('sketch'),
    name: 'Sketch',
    timeZone: 'UTC',
    startsAt: '2027-01-01T09:00:00Z',
    endsAt: '2027-01-01T18:00:00Z',
    origin: { kind: 'organizer' },
    venue: {
      schemaVersion: 1,
      name: 'Sketch',
      buildings: [],
      floors: levels.map((level) => ({ id: floorId(level), buildingId: null, level, label: `Level ${level}` })),
      spaces: [],
      nodes: names.map((name) => {
        const [x, y, level = 0] = nodes[name]!;
        return { id: node(name), floorId: floorId(level), kind: 'junction', name: name.toUpperCase(), position: { x, y } };
      }),
      edges: edges.map(([id, from, to, extra]) => ({
        id: edge(id),
        from: node(from),
        to: node(to),
        direction: 'both',
        kind: 'corridor',
        cost: 1,
        availability: { status: 'open' },
        stepFree: { status: 'unknown' },
        ...extra,
      })),
    },
    destinations: names.map((name) => ({
      id: to(name),
      nodeId: node(name),
      name: name.toUpperCase(),
      category: 'other',
      enabled: true,
    })),
    activities: [],
    checkpoints: names.map((name) => ({ id: at(name), nodeId: node(name), name: name.toUpperCase(), facing: 0 })),
    notices: [],
  };
}

export function model(event: EventConfig): VenueModel {
  const built = buildVenueModel(event);
  if (!built.ok) throw new Error(JSON.stringify(built.issues));
  return built.value;
}

export const sketch = (nodes: NodeSketch, edges: readonly EdgeSketch[]) => model(sketchEvent(nodes, edges));

export const node = (name: string) => asId<NodeId>(name);
export const edge = (name: string) => asId<EdgeId>(name);
export const to = (name: string) => asId<DestinationId>(`to-${name}`);
export const at = (name: string) => asId<CheckpointId>(`at-${name}`);
const floorId = (level: number) => asId<FloorId>(level < 0 ? `below-${-level}` : `level-${level}`);

export const query = (from: string, destination: string, profile: RouteProfile = 'standard'): RouteQuery => ({
  origin: { kind: 'checkpoint', checkpointId: at(from) },
  destinationId: to(destination),
  constraints: { profile },
});

export const plan = (
  from: readonly string[],
  destinations: readonly string[],
  overrides: readonly SignOverride[] = [],
  profiles: readonly RouteProfile[] = ['standard'],
): SignagePlan => ({ checkpointIds: from.map(at), destinationIds: destinations.map(to), profiles, overrides });

export const via = (name: string) => ({ kind: 'edge', edgeId: edge(name) }) as const;
export const starting = (name: string) => ({ kind: 'checkpoint', checkpointId: at(name) }) as const;

/** A plus-shaped crossing: C in the middle, N, E, S, W around it. */
export const CROSS_NODES: NodeSketch = { c: [0, 0], n: [0, -10], e: [10, 0], s: [0, 10], w: [-10, 0] };
export const CROSS_EDGES: readonly EdgeSketch[] = [
  ['cn', 'c', 'n'],
  ['ce', 'c', 'e'],
  ['cs', 'c', 's'],
  ['cw', 'c', 'w'],
];
