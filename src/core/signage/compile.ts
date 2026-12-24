import type {
  Approach,
  DestinationId,
  EdgeId,
  NodeId,
  RouteProfile,
  SignagePlan,
  SignageSpecification,
  SignConflict,
  SignDirection,
  SignFace,
  SignFaceId,
  SignItem,
  UnsignedJourney,
} from '../../contracts';
import { changesLevel, facingAfter, movement, onwardOptions, type VenueModel } from '../graph';
import { RoutePlanner } from '../routing/planner';
import { staleOverrides } from '../validation/semantics';

/** Change this whenever the same input would compile to different signs. */
export const COMPILER_VERSION = '1';

const PROFILE_ORDER: readonly RouteProfile[] = ['standard', 'step-free'];

/** "On this face, `destinationId` is reached by `edgeId`." */
interface Entry {
  readonly destinationId: DestinationId;
  readonly profile: RouteProfile;
  readonly edgeId: EdgeId;
  readonly source: SignItem['source'];
}

interface DraftFace {
  readonly nodeId: NodeId;
  readonly approach: Approach;
  /** Keyed so that journeys sharing a decision produce it once. */
  readonly entries: Map<string, Entry>;
}

export function signFaceId(nodeId: NodeId, approach: Approach): SignFaceId {
  const via = approach.kind === 'edge' ? approach.edgeId : approach.checkpointId;
  return `${nodeId}:${approach.kind}:${via}` as SignFaceId;
}

/** Semantics: docs/CONTRACTS.md, section 5. */
export function compileSignage(model: VenueModel, plan: SignagePlan): SignageSpecification {
  return compileWith(new RoutePlanner(model), plan);
}

/** For callers that go on to ask the same planner about routes. */
export function compileWith(planner: RoutePlanner, plan: SignagePlan): SignageSpecification {
  const { model } = planner;
  const drafts = new Map<SignFaceId, DraftFace>();
  const unsigned = collectDecisions(planner, plan, drafts);
  applyOverrides(model, plan, drafts);

  const faces: SignFace[] = [];
  const conflicts: SignConflict[] = [];
  for (const id of [...drafts.keys()].sort()) {
    const draft = drafts.get(id)!;
    if (draft.entries.size === 0) continue;
    faces.push(buildFace(model, id, draft));
    conflicts.push(...findConflicts(id, draft));
  }
  return { compilerVersion: COMPILER_VERSION, eventId: model.event.id, faces, conflicts, unsigned };
}

/**
 * Records a direction at every point of every journey where one is needed. Journeys to
 * the same destination continue identically once they meet, so each stops as soon as it
 * reaches a point another has already handled.
 */
function collectDecisions(
  planner: RoutePlanner,
  plan: SignagePlan,
  drafts: Map<SignFaceId, DraftFace>,
): readonly UnsignedJourney[] {
  const { model } = planner;
  const unsigned: UnsignedJourney[] = [];
  const profiles = PROFILE_ORDER.filter((profile) => plan.profiles.includes(profile));

  const handled = new Map<string, Set<SignFaceId>>();

  for (const checkpointId of new Set(plan.checkpointIds)) {
    for (const destinationId of new Set(plan.destinationIds)) {
      for (const profile of profiles) {
        const goal = `${destinationId}:${profile}`;
        const seen = handled.get(goal) ?? new Set();
        handled.set(goal, seen);
        const origin = { kind: 'checkpoint', checkpointId } as const;
        const way = planner.findWay({ origin, destinationId, constraints: { profile } });
        if (way.status === 'failed') {
          unsigned.push({ checkpointId, destinationId, profile, reason: way.reason });
          continue;
        }
        if (way.status === 'already-there') continue;

        let nodeId = way.start;
        let approach: Approach = origin;
        for (const { edge, toNodeId } of way.hops) {
          const here = signFaceId(nodeId, approach);
          if (seen.has(here)) break;
          seen.add(here);
          const needed =
            approach.kind === 'checkpoint' ||
            changesLevel(model, edge) ||
            onwardOptions(model, nodeId, approach).length !== 1;
          if (needed) addEntry(drafts, nodeId, approach, { destinationId, profile, edgeId: edge.id, source: 'compiled' });
          nodeId = toNodeId;
          approach = { kind: 'edge', edgeId: edge.id };
        }
      }
    }
  }
  return unsigned;
}

function applyOverrides(model: VenueModel, plan: SignagePlan, drafts: Map<SignFaceId, DraftFace>): void {
  const stale = staleOverrides(plan, model.event);
  const current = plan.overrides.filter((_, i) => !stale.has(i));

  for (const override of current) {
    const entries = drafts.get(signFaceId(override.nodeId, override.approach))?.entries;
    if (!entries) continue;
    if (override.kind === 'suppress-face') entries.clear();
    if (override.kind === 'suppress-direction') {
      for (const [key, entry] of entries) {
        if (entry.destinationId === override.destinationId && entry.profile === override.profile) entries.delete(key);
      }
    }
  }
  for (const override of current) {
    if (override.kind !== 'add-direction') continue;
    addEntry(drafts, override.nodeId, override.approach, {
      destinationId: override.destinationId,
      profile: override.profile,
      edgeId: override.outgoingEdgeId,
      source: 'override',
    });
  }
}

function addEntry(drafts: Map<SignFaceId, DraftFace>, nodeId: NodeId, approach: Approach, entry: Entry): void {
  const id = signFaceId(nodeId, approach);
  let draft = drafts.get(id);
  if (!draft) {
    draft = { nodeId, approach, entries: new Map() };
    drafts.set(id, draft);
  }
  const key = `${entry.destinationId}:${entry.profile}:${entry.edgeId}`;
  if (!draft.entries.has(key)) draft.entries.set(key, entry);
}

function buildFace(model: VenueModel, id: SignFaceId, { nodeId, approach, entries }: DraftFace): SignFace {
  const facing = facingAfter(model, nodeId, approach);
  const byEdge = groupBy(entries.values(), (entry) => entry.edgeId);
  const directions = [...byEdge.keys()].sort().map((edgeId): SignDirection => {
    const byDestination = groupBy(byEdge.get(edgeId)!, (entry) => entry.destinationId);
    const items = [...byDestination].map(
      ([destinationId, same]): SignItem => ({
        destinationId,
        label: model.destinations.get(destinationId)!.name,
        profiles: PROFILE_ORDER.filter((profile) => same.some((entry) => entry.profile === profile)),
        source: same.some((entry) => entry.source === 'override') ? 'override' : 'compiled',
      }),
    );
    items.sort((a, b) => compare(a.label, b.label) || compare(a.destinationId, b.destinationId));
    return { outgoingEdgeId: edgeId, ...movement(model, nodeId, facing, model.edges.get(edgeId)!), items };
  });
  const checkpointId = approach.kind === 'checkpoint' ? approach.checkpointId : null;
  return { id, nodeId, approach, facing, checkpointId, directions };
}

function findConflicts(faceId: SignFaceId, { entries }: DraftFace): SignConflict[] {
  const byJourney = groupBy(entries.values(), (entry) => `${entry.destinationId}:${entry.profile}`);
  return [...byJourney.keys()].sort().flatMap((key) => {
    const same = byJourney.get(key)!;
    if (same.length < 2) return [];
    const { destinationId, profile } = same[0]!;
    return [{ faceId, destinationId, profile, outgoingEdgeIds: same.map((entry) => entry.edgeId).sort() }];
  });
}

/** Map.groupBy, which phones from before 2024 lack. */
function groupBy<T, K>(items: Iterable<T>, keyOf: (item: T) => K): Map<K, T[]> {
  const groups = new Map<K, T[]>();
  for (const item of items) {
    const group = groups.get(keyOf(item));
    if (group) group.push(item);
    else groups.set(keyOf(item), [item]);
  }
  return groups;
}

/** Code-unit order, so that results do not depend on the visitor's language settings. */
function compare(a: string, b: string): number {
  return a < b ? -1 : a > b ? 1 : 0;
}
