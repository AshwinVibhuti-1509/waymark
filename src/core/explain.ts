import type { EdgeId, NavigationFailure, NodeId, RouteFailureReason } from '../contracts';
import type { VenueModel } from './graph';

/* Plain-text English for failures, so that both modes word them the same way. */

export function explainRouteFailure(model: VenueModel, reason: RouteFailureReason): string {
  switch (reason.code) {
    case 'unknown-origin':
      return 'This starting point is not part of the event.';
    case 'unknown-destination':
      return 'This destination is not part of the event.';
    case 'destination-disabled':
      return 'This destination is currently not in use.';
    case 'unreachable':
      return reason.closedEdgeIds.length > 0
        ? `There is no open route. Closed on the way: ${connections(model, reason.closedEdgeIds)}.`
        : 'No route connects these two places.';
    case 'no-confirmed-step-free-route':
      return reason.unverifiedEdgeIds.length > 0
        ? `No route is confirmed step-free. Not checked yet: ${connections(model, reason.unverifiedEdgeIds)}.`
        : 'None of the open routes is step-free.';
  }
}

export function explainNavigationFailure(model: VenueModel, failure: NavigationFailure): string {
  switch (failure.code) {
    case 'missing-direction':
      return `At ${place(model, failure.nodeId)} there are ${failure.optionEdgeIds.length} ways on and ${
        failure.signFaceId === null ? 'no sign' : 'the sign does not mention this destination'
      }.`;
    case 'conflicting-directions':
      return `The sign at ${place(model, failure.nodeId)} points ${failure.outgoingEdgeIds.length} different ways to this destination.`;
    case 'loop':
      return `The directions lead in a circle: ${[...failure.cycleNodeIds, failure.cycleNodeIds[0]!]
        .map((id) => place(model, id))
        .join(', ')}.`;
    case 'blocked': {
      const connection = connections(model, [failure.edgeId]);
      const why = {
        closed: 'it is closed',
        'wrong-way': 'it is one-way in the other direction',
        'not-confirmed-step-free': 'it is not confirmed step-free',
      }[failure.cause];
      return `At ${place(model, failure.nodeId)} the way on is ${connection}, but ${why}.`;
    }
    case 'dead-end':
      return `At ${place(model, failure.nodeId)} there is no way on.`;
    case 'destination-disabled':
      return 'This destination is currently not in use.';
    case 'unknown-checkpoint':
      return 'This starting point is not part of the event.';
    case 'unknown-destination':
      return 'This destination is not part of the event.';
  }
}

function place(model: VenueModel, id: NodeId): string {
  return model.nodes.get(id)?.name ?? id;
}

function connections(model: VenueModel, ids: readonly EdgeId[]): string {
  return ids
    .map((id) => {
      const edge = model.edges.get(id);
      return edge ? `${place(model, edge.from)} to ${place(model, edge.to)}` : id;
    })
    .join('; ');
}
