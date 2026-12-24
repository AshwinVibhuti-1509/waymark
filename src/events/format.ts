import type { Activity, EventConfig } from '../contracts';
import { isAnyTime, isCampusEvent } from './campus-events';

function part(iso: string, timeZone: string, options: Intl.DateTimeFormatOptions): string {
  return new Intl.DateTimeFormat('en-IN', { timeZone, ...options }).format(new Date(iso));
}

export function eventDates({ startsAt, endsAt, timeZone }: EventConfig): string {
  const day = (iso: string) => part(iso, timeZone, { day: 'numeric', month: 'short', year: 'numeric' });
  return day(startsAt) === day(endsAt) ? day(startsAt) : `${day(startsAt)} to ${day(endsAt)}`;
}

export function whenOf(event: EventConfig, activity: Activity): string {
  if (isAnyTime(event, activity)) return 'Any time';
  const { timeZone } = event;
  const time = (iso: string) => part(iso, timeZone, { hour: '2-digit', minute: '2-digit', hour12: false });
  return `${part(activity.startsAt, timeZone, { weekday: 'short', day: 'numeric', month: 'short' })}, ${time(activity.startsAt)} to ${time(activity.endsAt)}`;
}

/** Why an example is not real. The campus one takes place at real buildings. */
export function madeUp(event: EventConfig): string {
  return isCampusEvent(event) && event.origin.kind === 'demonstration'
    ? event.origin.notice
    : 'This event, its venue and its people are invented. It does not take place at RVCE.';
}

export function placeOf(event: EventConfig, activity: Activity): string {
  return event.destinations.find((destination) => destination.id === activity.destinationId)?.name ?? 'Place not found';
}
