/**
 * Events that take place on the RVCE campus. They are ordinary WAYMARK projects on the confirmed
 * campus paths, so the same validation, storage and files apply to them.
 *
 * There is one kind of entry, the activity. An activity that lasts as long as the event itself
 * has no time of its own: people see it as a task for any time.
 */
import { asId, type Activity, type ActivityId, type EventConfig, type EventId, type ProjectDocument } from '../contracts';
import { validateProject } from '../core';
import { RVCE_CONFIRMED_EVENT } from '../attendee/rvce/rvce-osm-campus';

const ID_PREFIX = 'rvce-event-';
export const CAMPUS_PLACES = RVCE_CONFIRMED_EVENT.destinations;

export interface EventDetails {
  readonly name: string;
  readonly description: string;
  /** As in `<input type="datetime-local">`, in campus time. */
  readonly start: string;
  readonly end: string;
}

export interface ActivityDraft {
  readonly title: string;
  readonly instructions: string;
  readonly destinationId: string;
  /** null: any time during the event. */
  readonly time: { readonly start: string; readonly end: string } | null;
}

export type Outcome<T> = { readonly ok: true; readonly value: T } | { readonly ok: false; readonly problems: readonly string[] };

/** The campus lies in India, which has one time zone and no daylight saving. */
const LOCAL = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/;
const OFFSET = 5.5 * 60 * 60 * 1000;

export function fromLocal(local: string): string | null {
  const iso = `${local}:00+05:30`;
  return LOCAL.test(local) && !Number.isNaN(Date.parse(iso)) ? iso : null;
}

export function toLocal(iso: string): string {
  return new Date(Date.parse(iso) + OFFSET).toISOString().slice(0, 16);
}

export function isCampusEvent(event: EventConfig): boolean {
  return event.id.startsWith(ID_PREFIX);
}

export function isAnyTime(event: EventConfig, activity: Activity): boolean {
  return Date.parse(activity.startsAt) === Date.parse(event.startsAt) && Date.parse(activity.endsAt) === Date.parse(event.endsAt);
}

export function createCampusEvent(details: EventDetails, key: string): Outcome<ProjectDocument> {
  const { venue, destinations, checkpoints, timeZone } = RVCE_CONFIRMED_EVENT;
  const empty: ProjectDocument = {
    format: 'waymark.project',
    schemaVersion: 1,
    event: {
      schemaVersion: 1,
      id: asId<EventId>(ID_PREFIX + key),
      name: '-',
      timeZone,
      startsAt: RVCE_CONFIRMED_EVENT.startsAt,
      endsAt: RVCE_CONFIRMED_EVENT.endsAt,
      origin: { kind: 'organizer' },
      venue,
      destinations,
      activities: [],
      checkpoints,
      notices: [],
    },
    plan: {
      checkpointIds: checkpoints.map((checkpoint) => checkpoint.id),
      destinationIds: destinations.map((destination) => destination.id),
      profiles: ['standard'],
      overrides: [],
    },
    installed: null,
    publication: { status: 'unpublished' },
    teams: [],
  };
  return withDetails(empty, details);
}

export function detailsOf({ event }: ProjectDocument): EventDetails {
  return { name: event.name, description: event.description ?? '', start: toLocal(event.startsAt), end: toLocal(event.endsAt) };
}

export function withDetails(project: ProjectDocument, details: EventDetails): Outcome<ProjectDocument> {
  const name = details.name.trim();
  const description = details.description.trim();
  const [startsAt, endsAt] = [fromLocal(details.start), fromLocal(details.end)];
  const problems = [
    ...(name ? [] : ['Give the event a name.']),
    ...(startsAt && endsAt ? [] : ['Choose when the event starts and ends.']),
    ...(startsAt && endsAt && Date.parse(endsAt) <= Date.parse(startsAt) ? ['The event must end after it starts.'] : []),
  ];
  if (problems.length > 0 || !startsAt || !endsAt) return { ok: false, problems };

  const outside = project.event.activities.filter(
    (activity) =>
      !isAnyTime(project.event, activity) &&
      (Date.parse(activity.startsAt) < Date.parse(startsAt) || Date.parse(activity.endsAt) > Date.parse(endsAt)),
  );
  if (outside.length > 0) {
    return { ok: false, problems: [`Move these first, they are outside the new times: ${outside.map((activity) => activity.title).join(', ')}.`] };
  }
  const { description: _old, ...rest } = project.event;
  return checked({
    ...project,
    event: {
      ...rest,
      name,
      ...(description ? { description } : {}),
      startsAt,
      endsAt,
      // Tasks for any time last as long as the event, so they move with it.
      activities: project.event.activities.map((activity) => (isAnyTime(project.event, activity) ? { ...activity, startsAt, endsAt } : activity)),
    },
  });
}

export function draftOf(event: EventConfig, activity: Activity): ActivityDraft {
  return {
    title: activity.title,
    instructions: activity.description ?? '',
    destinationId: activity.destinationId,
    time: isAnyTime(event, activity) ? null : { start: toLocal(activity.startsAt), end: toLocal(activity.endsAt) },
  };
}

/** Adds the activity, or replaces the one with the same id. */
export function withActivity(project: ProjectDocument, id: string, draft: ActivityDraft): Outcome<ProjectDocument> {
  const { event } = project;
  const title = draft.title.trim();
  const instructions = draft.instructions.trim();
  const place = event.destinations.find((destination) => destination.id === draft.destinationId);
  const startsAt = draft.time ? fromLocal(draft.time.start) : event.startsAt;
  const endsAt = draft.time ? fromLocal(draft.time.end) : event.endsAt;
  const problems = [
    ...(title ? [] : ['Give it a name.']),
    ...(instructions ? [] : ['Say what people should do there.']),
    ...(place ? [] : ['Choose a place.']),
    ...(startsAt && endsAt ? [] : ['Choose a start and an end, or "Any time".']),
    ...(startsAt && endsAt && Date.parse(endsAt) <= Date.parse(startsAt) ? ['It must end after it starts.'] : []),
    ...(startsAt && endsAt && (Date.parse(startsAt) < Date.parse(event.startsAt) || Date.parse(endsAt) > Date.parse(event.endsAt))
      ? ['It must take place during the event.']
      : []),
  ];
  if (problems.length > 0 || !place || !startsAt || !endsAt) return { ok: false, problems };
  const activity: Activity = {
    id: asId<ActivityId>(id),
    title,
    destinationId: place.id,
    startsAt,
    endsAt,
    status: 'scheduled',
    description: instructions,
  };
  const known = event.activities.some((each) => each.id === id);
  const activities = known ? event.activities.map((each) => (each.id === id ? activity : each)) : [...event.activities, activity];
  return checked({ ...project, event: { ...event, activities } });
}

export function withoutActivity(project: ProjectDocument, id: string): ProjectDocument {
  return { ...project, event: { ...project.event, activities: project.event.activities.filter((activity) => activity.id !== id) } };
}

/**
 * Puts a stored event on today's campus data: paths and names may have been corrected since.
 * Activities at a place that no longer exists are dropped and named.
 */
export function onCurrentCampus(project: ProjectDocument): { readonly project: ProjectDocument; readonly dropped: readonly string[] } {
  const { venue, destinations, checkpoints } = RVCE_CONFIRMED_EVENT;
  const places = new Set(destinations.map((destination) => destination.id));
  const kept = project.event.activities.filter((activity) => places.has(activity.destinationId));
  return {
    project: {
      ...project,
      event: { ...project.event, venue, destinations, checkpoints, activities: kept },
      plan: { ...project.plan, checkpointIds: checkpoints.map(({ id }) => id), destinationIds: destinations.map(({ id }) => id), overrides: [] },
      installed: null,
    },
    dropped: project.event.activities.filter((activity) => !places.has(activity.destinationId)).map((activity) => activity.title),
  };
}

/** Fixed times first, in order; then what can be done at any time. */
export function inOrder(event: EventConfig): readonly Activity[] {
  return [...event.activities].sort(
    (a, b) =>
      Number(isAnyTime(event, a)) - Number(isAnyTime(event, b)) ||
      Date.parse(a.startsAt) - Date.parse(b.startsAt) ||
      a.title.localeCompare(b.title),
  );
}

function checked(project: ProjectDocument): Outcome<ProjectDocument> {
  const problems = validateProject(project).filter((issue) => issue.severity === 'error').map((issue) => issue.message);
  return problems.length > 0 ? { ok: false, problems } : { ok: true, value: project };
}
