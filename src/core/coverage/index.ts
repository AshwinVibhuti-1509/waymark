import type {
  Approach,
  CheckpointId,
  CoverageQuery,
  CoverageResult,
  DestinationId,
  NavigationEdge,
  NavigationFailure,
  NodeId,
  RouteProfile,
  SignageSpecification,
  SignFace,
  SignFaceId,
  VisitorWalk,
  WalkStep,
} from '../../contracts';
import { onwardOptions, type VenueModel } from '../graph';
import { signFaceId } from '../signage';

/** Walks the modeled visitor through the signs. Semantics: docs/CONTRACTS.md, section 6. */
export function checkCoverage(
  model: VenueModel,
  signage: SignageSpecification,
  query: CoverageQuery,
): CoverageResult {
  const faces = new Map(signage.faces.map((face) => [face.id, face]));
  const walks = query.checkpointIds.flatMap((checkpointId) =>
    query.destinationIds.flatMap((destinationId) =>
      query.profiles.map((profile) => walk(model, faces, checkpointId, destinationId, profile)),
    ),
  );
  const arrivedCount = walks.filter((result) => result.outcome.status === 'arrived').length;
  return { walks, arrivedCount, failedCount: walks.length - arrivedCount };
}

function walk(
  model: VenueModel,
  faces: ReadonlyMap<SignFaceId, SignFace>,
  checkpointId: CheckpointId,
  destinationId: DestinationId,
  profile: RouteProfile,
): VisitorWalk {
  const steps: WalkStep[] = [];
  const finish = (outcome: VisitorWalk['outcome']): VisitorWalk => ({
    checkpointId,
    destinationId,
    profile,
    steps,
    outcome,
  });
  const fail = (failure: NavigationFailure) => finish({ status: 'failed', failure });

  const checkpoint = model.checkpoints.get(checkpointId);
  if (!checkpoint) return fail({ code: 'unknown-checkpoint' });
  const destination = model.destinations.get(destinationId);
  if (!destination) return fail({ code: 'unknown-destination' });
  if (!destination.enabled) return fail({ code: 'destination-disabled' });

  let nodeId = checkpoint.nodeId;
  let approach: Approach = { kind: 'checkpoint', checkpointId };
  /** Where the visitor has stood and from which side, with the step taken there. */
  const visited = new Map<SignFaceId, number>();

  for (;;) {
    if (nodeId === destination.nodeId) return finish({ status: 'arrived' });

    // The face id names exactly one (node, approach) state, whether or not a face exists.
    const state = signFaceId(nodeId, approach);
    const firstVisit = visited.get(state);
    if (firstVisit !== undefined) {
      return fail({ code: 'loop', cycleNodeIds: steps.slice(firstVisit).map((step) => step.nodeId) });
    }
    visited.set(state, steps.length);

    const face = faces.get(state);
    const signed = (face?.directions ?? []).filter((direction) =>
      direction.items.some((item) => item.destinationId === destinationId && item.profiles.includes(profile)),
    );
    if (signed.length > 1) {
      return fail({
        code: 'conflicting-directions',
        nodeId,
        signFaceId: state,
        outgoingEdgeIds: signed.map((direction) => direction.outgoingEdgeId),
      });
    }

    const options = onwardOptions(model, nodeId, approach);
    const edge = signed[0] ? model.edges.get(signed[0].outgoingEdgeId) : options[0]?.edge;
    if (!signed[0] && options.length > 1) {
      return fail({
        code: 'missing-direction',
        nodeId,
        approach,
        signFaceId: face?.id ?? null,
        optionEdgeIds: options.map((option) => option.edge.id),
      });
    }
    if (!edge) return fail({ code: 'dead-end', nodeId });

    const cause = obstacle(edge, nodeId, profile);
    if (cause) return fail({ code: 'blocked', nodeId, edgeId: edge.id, cause });

    steps.push({
      nodeId,
      approach,
      basis: signed[0] ? 'sign' : 'only-way',
      signFaceId: signed[0] ? state : null,
      edgeId: edge.id,
    });
    nodeId = edge.from === nodeId ? edge.to : edge.from;
    approach = { kind: 'edge', edgeId: edge.id };
  }
}

function obstacle(
  edge: NavigationEdge,
  nodeId: NodeId,
  profile: RouteProfile,
): Extract<NavigationFailure, { code: 'blocked' }>['cause'] | null {
  if (edge.availability.status === 'closed') return 'closed';
  if (edge.direction === 'forward' && edge.from !== nodeId) return 'wrong-way';
  if (profile === 'step-free' && edge.stepFree.status !== 'confirmed') return 'not-confirmed-step-free';
  return null;
}
