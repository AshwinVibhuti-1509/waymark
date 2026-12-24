import { describe, expect, it } from 'vitest';
import type { ProjectDocument } from '../contracts';
import { parseProject, serializeDocument, validateProject } from '../core';
import { createCampusEvent, detailsOf, draftOf, inOrder, isAnyTime, isCampusEvent, onCurrentCampus, withActivity, withDetails, withoutActivity, type ActivityDraft, type Outcome } from './campus-events';
import { countOf, withState } from './progress';

const details = { name: ' Welcome day ', description: '', start: '2027-01-11T09:00', end: '2027-01-11T17:00' };
const tour: ActivityDraft = { title: 'Library tour', instructions: 'Meet beside the library.', destinationId: 'to-new-library', time: { start: '2027-01-11T10:00', end: '2027-01-11T11:00' } };
const task: ActivityDraft = { title: 'Find Physics', instructions: 'Second floor.', destinationId: 'to-chemical-engineering', time: null };
function get(outcome: Outcome<ProjectDocument>): ProjectDocument {
  if (!outcome.ok) throw new Error(outcome.problems.join());
  return outcome.value;
}
const problems = (outcome: Outcome<ProjectDocument>) => (outcome.ok ? [] : outcome.problems.join(' '));
const event = get(createCampusEvent(details, 'one'));
const planned = get(withActivity(get(withActivity(event, 'b', task)), 'a', tour));

describe('an event on the campus', () => {
  it('is an ordinary valid project that survives being saved', () => {
    expect(validateProject(planned).filter((issue) => issue.severity === 'error')).toEqual([]);
    const again = parseProject(serializeDocument(planned));
    expect(again.ok && again.document).toEqual(planned);
    expect(isCampusEvent(planned.event)).toBe(true);
    expect(planned.event.origin.kind).toBe('organizer');
    expect(detailsOf(planned)).toEqual({ ...details, name: 'Welcome day' });
  });

  it('keeps times in campus time, whatever the computer is set to', () => {
    expect(event.event.startsAt).toBe('2027-01-11T09:00:00+05:30');
    expect(draftOf(planned.event, planned.event.activities[1]!)).toEqual(tour);
  });

  it('shows fixed times first, then tasks for any time', () => {
    expect(inOrder(planned.event).map(({ title }) => title)).toEqual(['Library tour', 'Find Physics']);
    expect(planned.event.activities.map((each) => isAnyTime(planned.event, each))).toEqual([true, false]);
  });

  it('refuses incomplete or impossible input and says why', () => {
    expect(problems(createCampusEvent({ ...details, name: ' ' }, 'x'))).toMatch(/name/);
    expect(problems(createCampusEvent({ ...details, end: details.start }, 'x'))).toMatch(/end after/);
    expect(problems(createCampusEvent({ ...details, start: '' }, 'x'))).toMatch(/when/);
    expect(problems(withActivity(event, 'x', { title: '', instructions: '', destinationId: '', time: null }))).toMatch(/name.*do there.*place/);
    expect(problems(withActivity(event, 'x', { ...tour, time: { start: '2027-01-11T11:00', end: '2027-01-11T10:00' } }))).toMatch(/end after/);
    expect(problems(withActivity(event, 'x', { ...tour, time: { start: '2027-01-12T10:00', end: '2027-01-12T11:00' } }))).toMatch(/during the event/);
    // A place without a confirmed path cannot be chosen.
    expect(problems(withActivity(event, 'x', { ...tour, destinationId: 'to-mca' }))).toMatch(/place/);
  });

  it('changes and removes activities', () => {
    const changed = get(withActivity(planned, 'a', { ...tour, title: 'Tour' }));
    expect(changed.event.activities.map(({ title }) => title)).toEqual(['Find Physics', 'Tour']);
    expect(withoutActivity(changed, 'a').event.activities.map(({ id }) => id)).toEqual(['b']);
  });

  it('moves tasks for any time with the event, and does not lose fixed ones', () => {
    const longer = get(withDetails(planned, { ...details, end: '2027-01-12T17:00' }));
    expect(longer.event.activities.map((each) => isAnyTime(longer.event, each))).toEqual([true, false]);
    expect(problems(withDetails(planned, { ...details, start: '2027-01-11T10:30' }))).toMatch(/Library tour/);
  });

  it('drops activities at places that have left the map, and names them', () => {
    const old = { ...planned, event: { ...planned.event, activities: [...planned.event.activities, { ...planned.event.activities[1]!, id: 'c' as never, title: 'Old', destinationId: 'to-kriyakalpa' as never }] } };
    const { project, dropped } = onCurrentCampus(old);
    expect(dropped).toEqual(['Old']);
    expect(project.event.activities).toHaveLength(2);
  });
});

it('counts what was ticked', () => {
  const progress = withState(withState({}, 'a', 'done'), 'b', 'doing');
  expect(countOf(['a', 'b', 'c'], progress)).toEqual({ total: 3, done: 1, doing: 1 });
  expect(countOf(['a'], withState(progress, 'a', 'todo'))).toEqual({ total: 1, done: 0, doing: 0 });
});
