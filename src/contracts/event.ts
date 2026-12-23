import type { ActivityId, CheckpointId, DestinationId, EventId, NodeId, NoticeId } from './ids';
import type { HeadingDegrees, IsoDateTime } from './units';
import type { Venue } from './venue';
import type { VenueChange } from './disruption';

/* SOURCE DATA, PUBLIC. Anything reachable from EventConfig may be published to
 * every attendee. Team names, rosters and assignments must never be placed here;
 * they live in team.ts. */

export type DataOrigin =
  /** Fictional content. The interface must show `notice` wherever the event is used. */
  | { readonly kind: 'demonstration'; readonly notice: string }
  | { readonly kind: 'organizer' };

export type DestinationCategory =
  | 'registration'
  | 'stage'
  | 'workspace'
  | 'workshop'
  | 'mentoring'
  | 'food'
  | 'help'
  | 'facilities'
  | 'exit'
  | 'other';

/** A place attendees can ask for. Several destinations may share one node. */
export interface Destination {
  readonly id: DestinationId;
  readonly nodeId: NodeId;
  /** Printed on signs, so keep it short. */
  readonly name: string;
  readonly category: DestinationCategory;
  /** A disabled destination stays in the data but cannot be routed to or signed. */
  readonly enabled: boolean;
  readonly description?: string;
  /** Extra search terms. */
  readonly keywords?: readonly string[];
}

/** Something scheduled. It has no position of its own: it happens at a destination. */
export interface Activity {
  readonly id: ActivityId;
  readonly title: string;
  readonly destinationId: DestinationId;
  readonly startsAt: IsoDateTime;
  readonly endsAt: IsoDateTime;
  readonly status: 'scheduled' | 'cancelled';
  readonly host?: string;
  readonly description?: string;
}

/** A known place where a visitor can start: a printed QR code at a node. */
export interface Checkpoint {
  readonly id: CheckpointId;
  readonly nodeId: NodeId;
  readonly name: string;
  /**
   * The way a visitor faces while reading the checkpoint sign. null = not known, in
   * which case no left/right may be stated for the first step.
   */
  readonly facing: HeadingDegrees | null;
}

/** An organizer announcement about changes that `EventConfig` already reflects. */
export interface VenueNotice {
  readonly id: NoticeId;
  readonly postedAt: IsoDateTime;
  readonly message: string;
  readonly changes: readonly VenueChange[];
}

export interface EventConfig {
  readonly schemaVersion: 1;
  readonly id: EventId;
  readonly name: string;
  readonly description?: string;
  /** IANA name, e.g. Asia/Kolkata. */
  readonly timeZone: string;
  readonly startsAt: IsoDateTime;
  readonly endsAt: IsoDateTime;
  readonly origin: DataOrigin;
  readonly venue: Venue;
  readonly destinations: readonly Destination[];
  readonly activities: readonly Activity[];
  readonly checkpoints: readonly Checkpoint[];
  readonly notices: readonly VenueNotice[];
}
