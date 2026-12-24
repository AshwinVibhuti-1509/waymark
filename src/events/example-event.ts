/** A small event for people who open WAYMARK for the first time. The places are real, the day is not. */
import type { ProjectDocument } from '../contracts';
import { createCampusEvent, withActivity, type ActivityDraft } from './campus-events';

const at = (start: string, end: string) => ({ start: `2027-01-11T${start}`, end: `2027-01-11T${end}` });
const ACTIVITIES: readonly (ActivityDraft & { readonly id: string })[] = [
  { id: 'welcome-talk', title: 'Welcome talk', instructions: 'Take a seat and hear how the day works.', destinationId: 'to-iem-auditorium', time: at('10:00', '11:00') },
  { id: 'lunch', title: 'Lunch together', instructions: 'Meet the others at the Food Court. It is not the same as Mingos Café.', destinationId: 'to-big-mingos', time: at('12:30', '13:30') },
  { id: 'library', title: 'Find the New Library', instructions: 'Walk there and see what is around it.', destinationId: 'to-new-library', time: null },
  { id: 'physics', title: 'Visit the Physics Department', instructions: 'It is on the second floor of the Chemical Engineering building.', destinationId: 'to-chemical-engineering', time: null },
];

function build(): ProjectDocument {
  let outcome = createCampusEvent({ name: 'Campus welcome day', description: 'A first day on campus.', start: '2027-01-11T09:00', end: '2027-01-11T16:00' }, 'example');
  for (const { id, ...draft } of ACTIVITIES) if (outcome.ok) outcome = withActivity(outcome.value, id, draft);
  if (!outcome.ok) throw new Error(`Example event: ${outcome.problems.join(' ')}`);
  const project = outcome.value;
  return { ...project, event: { ...project.event, origin: { kind: 'demonstration', notice: 'No such day is planned. The places are real.' } } };
}

export const EXAMPLE_EVENT = build().event;
