import { ID_PATTERN, LIMITS, type CheckpointId, type EventId } from '../../contracts';

/**
 * The text inside a checkpoint QR code: {appUrl}#/go/{eventId}/at/{checkpointId}
 *
 * Hash routing needs no server rewrites. The link names a public place and contains
 * nothing about the person scanning it.
 */
export function checkpointLink(appUrl: string, eventId: EventId, checkpointId: CheckpointId): string {
  return `${appUrl.replace(/[?#].*$/, '')}#/go/${eventId}/at/${checkpointId}`;
}

export interface CheckpointTarget {
  readonly eventId: EventId;
  readonly checkpointId: CheckpointId;
}

/** Accepts a full link or just its hash; null if it is not a checkpoint link. */
export function readCheckpointLink(text: string): CheckpointTarget | null {
  const match = /#\/go\/([^/?#]+)\/at\/([^/?#]+)$/.exec(text.trim());
  const [, eventId, checkpointId] = match ?? [];
  if (!isId(eventId) || !isId(checkpointId)) return null;
  return { eventId: eventId as EventId, checkpointId: checkpointId as CheckpointId };
}

function isId(value: string | undefined): value is string {
  return value !== undefined && value.length <= LIMITS.idLength && ID_PATTERN.test(value);
}
