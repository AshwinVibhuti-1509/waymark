import type {
  EdgeAvailability,
  EventConfig,
  NavigationEdge,
  Result,
  ValidationIssue,
  VenueChange,
} from '../../contracts';
import { validateEvent } from '../validation';

/** Applies changes in order to a copy. Fails as a whole if any change does not apply. */
export function applyVenueChanges(event: EventConfig, changes: readonly VenueChange[]): Result<EventConfig> {
  let current = event;
  for (const [i, change] of changes.entries()) {
    const applied = applyOne(current, change);
    if (typeof applied === 'string') {
      const issue: ValidationIssue = {
        code: 'missing-reference',
        severity: 'error',
        path: ['changes', i],
        message: applied,
      };
      return { ok: false, issues: [issue] };
    }
    current = applied;
  }
  const errors = validateEvent(current).filter((issue) => issue.severity === 'error');
  return errors.length > 0 ? { ok: false, issues: errors } : { ok: true, value: current };
}

/** The changed event, or a message saying what is missing. */
function applyOne(event: EventConfig, change: VenueChange): EventConfig | string {
  switch (change.kind) {
    case 'close-edge': {
      const closed: EdgeAvailability =
        change.reason === undefined ? { status: 'closed' } : { status: 'closed', reason: change.reason };
      return editEdge(event, change.edgeId, (edge) => ({ ...edge, availability: closed }));
    }
    case 'reopen-edge':
      return editEdge(event, change.edgeId, (edge) => ({ ...edge, availability: { status: 'open' } }));
    case 'set-edge-cost':
      return editEdge(event, change.edgeId, (edge) => ({ ...edge, cost: change.cost }));
    case 'add-edge':
      return withEdges(event, [...event.venue.edges, change.edge]);
    case 'remove-edge':
      return event.venue.edges.some((edge) => edge.id === change.edgeId)
        ? withEdges(event, event.venue.edges.filter((edge) => edge.id !== change.edgeId))
        : missing('connection', change.edgeId);
    case 'move-destination':
      if (!event.venue.nodes.some((node) => node.id === change.nodeId)) return missing('node', change.nodeId);
      return editDestination(event, change.destinationId, { nodeId: change.nodeId });
    case 'disable-destination':
      return editDestination(event, change.destinationId, { enabled: false });
    case 'enable-destination':
      return editDestination(event, change.destinationId, { enabled: true });
    case 'move-activity': {
      if (!event.destinations.some((destination) => destination.id === change.destinationId)) {
        return missing('destination', change.destinationId);
      }
      const activities = edit(event.activities, change.activityId, (activity) => ({
        ...activity,
        destinationId: change.destinationId,
      }));
      return activities ? { ...event, activities } : missing('activity', change.activityId);
    }
  }
}

function editEdge(
  event: EventConfig,
  id: NavigationEdge['id'],
  change: (edge: NavigationEdge) => NavigationEdge,
): EventConfig | string {
  const edges = edit(event.venue.edges, id, change);
  return edges ? withEdges(event, edges) : missing('connection', id);
}

function editDestination(
  event: EventConfig,
  id: EventConfig['destinations'][number]['id'],
  fields: Partial<EventConfig['destinations'][number]>,
): EventConfig | string {
  const destinations = edit(event.destinations, id, (destination) => ({ ...destination, ...fields }));
  return destinations ? { ...event, destinations } : missing('destination', id);
}

function withEdges(event: EventConfig, edges: readonly NavigationEdge[]): EventConfig {
  return { ...event, venue: { ...event.venue, edges } };
}

/** Replaces the item with this id, or returns null if there is none. */
function edit<T extends { readonly id: string }>(
  items: readonly T[],
  id: T['id'],
  change: (item: T) => T,
): readonly T[] | null {
  return items.some((item) => item.id === id) ? items.map((item) => (item.id === id ? change(item) : item)) : null;
}

function missing(what: string, id: string): string {
  return `There is no ${what} "${id}".`;
}
