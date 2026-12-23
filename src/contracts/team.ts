import type { DestinationId, EventId, MemberId, TeamId } from './ids';
import type { IsoDateTime } from './units';

/* SOURCE DATA, PRIVATE. Never part of a published event. The organizer's project
 * holds every team; an attendee receives at most one TeamPass. */

export interface TeamMember {
  readonly id: MemberId;
  readonly displayName: string;
  readonly role?: string;
  /** Must be true for every member when the event's origin is 'demonstration'. */
  readonly fictional: boolean;
}

/** A member of the bundled demonstration. Not a real person. */
export type DemonstrationParticipant = TeamMember & { readonly fictional: true };

/**
 * A place someone deliberately chose. It is not a tracked position, and it is not
 * live: `setAt` must be displayed with it.
 */
export interface MeetingPoint {
  readonly destinationId: DestinationId;
  readonly setAt: IsoDateTime;
  readonly note?: string;
}

export interface Team {
  readonly id: TeamId;
  readonly name: string;
  readonly workspaceId: DestinationId | null;
  readonly members: readonly TeamMember[];
  readonly meetingPoint: MeetingPoint | null;
}

/** Everything one team may know about itself, and nothing about any other team. */
export interface TeamPass {
  readonly eventId: EventId;
  readonly team: Team;
}
