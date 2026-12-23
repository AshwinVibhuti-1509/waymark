import type { ProjectDocument, PublishedEventDocument } from './documents';
import type { EventId } from './ids';
import type { TeamPass } from './team';
import type { IsoDateTime } from './units';
import type { ValidationIssue } from './validation';

/**
 * What the active data service really does. Interface text about saving, sharing or
 * privacy must follow these values, not assumptions.
 */
export type ServiceCapabilities =
  | {
      readonly mode: 'local';
      readonly storage: 'this-browser';
      readonly sharedAcrossDevices: false;
      readonly serverAuthorization: false;
    }
  /** Mode B. No implementation exists. */
  | {
      readonly mode: 'shared';
      readonly storage: 'server';
      readonly sharedAcrossDevices: true;
      readonly serverAuthorization: true;
    };

export type ServiceError =
  | { readonly code: 'not-found' }
  /** The stored or fetched document could not be read. */
  | { readonly code: 'unreadable'; readonly issues: readonly ValidationIssue[] }
  | { readonly code: 'storage-full' }
  | { readonly code: 'storage-unavailable' }
  | { readonly code: 'network' };

export type ServiceResult<T> =
  | { readonly ok: true; readonly value: T }
  | { readonly ok: false; readonly error: ServiceError };

export interface ProjectSummary {
  readonly eventId: EventId;
  readonly name: string;
  readonly savedAt: IsoDateTime;
}

/** Organizer only. */
export interface ProjectStore {
  list(): Promise<ServiceResult<readonly ProjectSummary[]>>;
  /** `issues` as in ParseResult: a draft with errors still loads. */
  load(
    eventId: EventId,
  ): Promise<ServiceResult<{ readonly project: ProjectDocument; readonly issues: readonly ValidationIssue[] }>>;
  /** Replaces any project with the same event id. */
  save(project: ProjectDocument): Promise<ServiceResult<ProjectSummary>>;
  remove(eventId: EventId): Promise<ServiceResult<null>>;
}

/** Attendee side. */
export interface PublishedEventSource {
  /**
   * Local mode looks, in order, at events published in this browser, then at the
   * static file /events/{eventId}.json of this deployment.
   */
  load(eventId: EventId): Promise<ServiceResult<PublishedEventDocument>>;
  /** Local mode: makes the event available in this browser only. */
  publish(document: PublishedEventDocument): Promise<ServiceResult<null>>;
}

/** Attendee side. Exposes the single pass held on this device and never a list of teams. */
export interface TeamPassHolder {
  current(eventId: EventId): Promise<ServiceResult<TeamPass | null>>;
  hold(pass: TeamPass): Promise<ServiceResult<null>>;
  discard(eventId: EventId): Promise<ServiceResult<null>>;
}

export interface WaymarkDataService {
  readonly capabilities: ServiceCapabilities;
  readonly projects: ProjectStore;
  readonly events: PublishedEventSource;
  readonly teamPass: TeamPassHolder;
}
