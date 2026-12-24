import { Suspense, lazy, useEffect, useRef, useState } from 'react';
import { LIMITS, type Activity, type ProjectDocument } from '../contracts';
import { parseProject, serializeDocument } from '../core';
import { AppBar, HOST_LINKS } from '../app/AppBar';
import { downloadTextFile } from '../components/format';
import {
  CAMPUS_PLACES,
  createCampusEvent,
  detailsOf,
  draftOf,
  inOrder,
  isAnyTime,
  isCampusEvent,
  onCurrentCampus,
  toLocal,
  withActivity,
  withDetails,
  withoutActivity,
  type ActivityDraft,
  type EventDetails,
  type Outcome,
} from '../events/campus-events';
import { eventDates, madeUp, placeOf, whenOf } from '../events/format';
import { countOf, readProgress, writeProgress, type Progress, type TaskState } from '../events/progress';
import { useEvents, type KnownEvent } from '../events/useEvents';
import { STATE_LABEL } from '../participant/Tasks';

const Toolkit = lazy(() => import('./Toolkit').then((module) => ({ default: module.Toolkit })));

export type HostPage = 'overview' | 'activities' | 'progress' | 'toolkit';
const HREF: Readonly<Record<HostPage, string>> = {
  overview: '#/host',
  activities: '#/host/activities',
  progress: '#/host/progress',
  toolkit: '#/host/toolkit',
};
type Editing = { readonly kind: 'event'; readonly project: ProjectDocument | null } | { readonly kind: 'activity'; readonly activity: Activity | null; readonly anyTime: boolean } | null;
/** What an action on the overview opens on the next page. */
let requested: 'event' | 'activity' | null = null;

const newKey = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

export function HostApp({ page }: { readonly page: HostPage }) {
  const { events, current, notice, choose, save, remove } = useEvents();
  return (
    <div className="pr-page">
      <AppBar role="Host" links={HOST_LINKS} current={HREF[page]} other={{ href: '#/explore', label: 'Participant' }} />
      <main className="pr-main" data-wide={page === 'toolkit'}>
        {page === 'toolkit' ? (
          <Suspense fallback={<p role="status">Loading the toolkit…</p>}><Toolkit /></Suspense>
        ) : events === null ? (
          <p role="status">Loading your events…</p>
        ) : (
          <>
            {notice && <p className="pr-demo" role="alert">{notice}</p>}
            {page === 'overview' && <Overview events={events} current={current} choose={choose} />}
            {page === 'activities' && <Activities events={events} current={current} choose={choose} save={save} remove={remove} />}
            {page === 'progress' && <ProgressPage events={events} current={current} choose={choose} />}
          </>
        )}
      </main>
    </div>
  );
}

interface PageProps {
  readonly events: readonly KnownEvent[];
  readonly current: KnownEvent | null;
  readonly choose: (id: string) => void;
}

function EventTitle({ events, current, choose, children }: PageProps & { readonly children?: React.ReactNode }) {
  if (!current) return null;
  const { event, project } = current;
  return (
    <div className="pr-title">
      <h1>{event.name}</h1>
      <p>{eventDates(event)} · {project ? 'Stored in this browser' : 'Made-up example'}</p>
      {children}
      {events.length > 1 && (
        <div className="field pr-choose">
          <label htmlFor="host-event">Event</label>
          <select id="host-event" className="select" value={event.id} onChange={(e) => choose(e.target.value)}>
            {events.map((each) => <option key={each.event.id} value={each.event.id}>{each.event.name}</option>)}
          </select>
        </div>
      )}
    </div>
  );
}

function go(page: HostPage, what: 'event' | 'activity' | null = null) {
  requested = what;
  window.location.hash = HREF[page];
}

function Overview(props: PageProps) {
  const { current } = props;
  const event = current?.event;
  const activities = event ? inOrder(event) : [];
  const tasks = event ? activities.filter((activity) => isAnyTime(event, activity)).length : 0;
  const count = event ? countOf(activities.map(({ id }) => id), readProgress(event.id)) : null;
  const places = new Set(activities.map((activity) => activity.destinationId)).size;
  return (
    <>
      <EventTitle {...props} />
      {event && count && (
        <p className="hs-facts" data-testid="host-facts">
          <span><strong>{activities.length - tasks}</strong> {activities.length - tasks === 1 ? 'activity' : 'activities'} with a time</span>
          {tasks > 0 && <span><strong>{tasks}</strong> {tasks === 1 ? 'task' : 'tasks'} for any time</span>}
          <span><strong>{places}</strong> {places === 1 ? 'place' : 'places'}</span>
          <span><strong>{count.done} of {count.total}</strong> completed in this browser</span>
        </p>
      )}
      <div className="hs-split">
        <section aria-labelledby="hs-do">
          <h2 id="hs-do">What do you want to do?</h2>
          <div className="hs-actions">
            {current?.project ? (
              <>
                <button type="button" data-main="true" onClick={() => go('activities', 'activity')}><strong>Add activity</strong><span>Say what happens, where and when</span></button>
                <button type="button" onClick={() => go('activities')}><strong>Manage tasks</strong><span>Change or remove what is planned</span></button>
                <button type="button" onClick={() => go('activities', 'event')}><strong>Create event</strong><span>Start another one on the RVCE campus</span></button>
              </>
            ) : (
              <>
                <button type="button" data-main="true" onClick={() => go('activities', 'event')}><strong>Create event</strong><span>Plan your own on the RVCE campus</span></button>
                <button type="button" onClick={() => go('activities')}><strong>See the example&apos;s activities</strong><span>How a planned event looks</span></button>
              </>
            )}
            <button type="button" onClick={() => go('progress')}><strong>View progress</strong><span>What has been completed</span></button>
            <button type="button" onClick={() => go('toolkit')}><strong>Generate signs and QR codes</strong><span>And see what changes when a corridor closes</span></button>
          </div>
        </section>
        {event && (
          <section aria-labelledby="hs-next">
            <h2 id="hs-next">Planned</h2>
            {activities.length === 0 ? <p>Nothing yet. Add the first activity.</p> : (
              <ol className="hs-plan">
                {activities.slice(0, 5).map((activity) => (
                  <li key={activity.id}><span>{whenOf(event, activity)}</span><strong>{activity.title}</strong><span>{placeOf(event, activity)}</span></li>
                ))}
              </ol>
            )}
            {activities.length > 5 && <a className="btn-link" href={HREF.activities}>All {activities.length}</a>}
          </section>
        )}
      </div>
    </>
  );
}

function Activities({ events, current, choose, save, remove }: PageProps & Pick<ReturnType<typeof useEvents>, 'save' | 'remove'>) {
  const project = current?.project ?? null;
  const [editing, setEditing] = useState<Editing>(() => {
    const what = requested;
    requested = null;
    if (what === 'event') return { kind: 'event', project: null };
    return what === 'activity' && project ? { kind: 'activity', activity: null, anyTime: false } : null;
  });
  const [message, setMessage] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string | null>(null);
  const file = useRef<HTMLInputElement>(null);

  async function store(outcome: Outcome<ProjectDocument>, done: string): Promise<readonly string[]> {
    if (!outcome.ok) return outcome.problems;
    const failed = await save(outcome.value);
    if (failed) return [failed];
    setEditing(null);
    setMessage(done);
    return [];
  }

  async function open(chosen: File) {
    if (chosen.size > LIMITS.documentBytes) return setMessage('This file is too large to be an event.');
    const parsed = parseProject(await chosen.text());
    if (!parsed.ok) return setMessage('This file is not a WAYMARK event.');
    if (!isCampusEvent(parsed.document.event)) return setMessage('This event is not on the RVCE campus. Open it under Advanced.');
    const failed = await save(onCurrentCampus(parsed.document).project);
    setMessage(failed ?? `Opened "${parsed.document.event.name}".`);
  }

  if (editing?.kind === 'event') {
    return <EventForm project={editing.project} cancel={() => setEditing(null)} submit={(details) =>
      store(editing.project ? withDetails(editing.project, details) : createCampusEvent(details, newKey()), editing.project ? 'Event changed.' : 'Event created. Now add the first activity.')} />;
  }
  if (editing?.kind === 'activity' && project) {
    const { activity, anyTime } = editing;
    return <ActivityForm project={project} activity={activity} anyTime={anyTime} cancel={() => setEditing(null)} submit={(draft) =>
      store(withActivity(project, activity?.id ?? `act-${newKey()}`, draft), activity ? 'Changed.' : `Added "${draft.title.trim()}".`)} />;
  }

  const event = current?.event;
  return (
    <>
      <EventTitle events={events} current={current} choose={(id) => { choose(id); setMessage(null); }}>
        {event?.description && project && <p>{event.description}</p>}
      </EventTitle>
      {message && <p className="pr-done" role="status">{message}</p>}
      <div className="hs-bar">
        {project ? (
          <>
            <button type="button" className="btn btn-signal" onClick={() => setEditing({ kind: 'activity', activity: null, anyTime: false })}>Add activity</button>
            <button type="button" className="btn" onClick={() => setEditing({ kind: 'activity', activity: null, anyTime: true })}>Add task for any time</button>
            <button type="button" className="btn" onClick={() => setEditing({ kind: 'event', project })}>Change event</button>
          </>
        ) : (
          <button type="button" className="btn btn-signal" onClick={() => setEditing({ kind: 'event', project: null })}>Create event</button>
        )}
      </div>
      {event && !project && <p className="pr-demo" role="note"><strong>Made-up example.</strong> {madeUp(event)} It cannot be changed: create your own event to plan activities on campus.</p>}
      {event && (event.activities.length === 0 ? (
        <div className="pr-empty"><h2>No activities yet</h2><p>An activity has a name, instructions, a place and, if you like, a time.</p></div>
      ) : (
        <ol className="hs-list">
          {inOrder(event).map((activity) => (
            <li key={activity.id}>
              <div className="hs-item">
                <strong>{activity.title}</strong>
                <span>{placeOf(event, activity)} · {whenOf(event, activity)}</span>
                {activity.description && <p>{activity.description}</p>}
              </div>
              {project && (confirming === activity.id ? (
                <div className="hs-row" role="group" aria-label={`Remove ${activity.title}?`}>
                  <button type="button" className="btn btn-signal" autoFocus onClick={() => { setConfirming(null); void store({ ok: true, value: withoutActivity(project, activity.id) }, `Removed "${activity.title}".`); }}>Yes, remove</button>
                  <button type="button" className="btn" onClick={() => setConfirming(null)}>Keep</button>
                </div>
              ) : (
                <div className="hs-row">
                  <button type="button" className="btn" aria-label={`Change ${activity.title}`} onClick={() => setEditing({ kind: 'activity', activity, anyTime: false })}>Change</button>
                  <button type="button" className="btn btn-ghost" aria-label={`Remove ${activity.title}`} onClick={() => setConfirming(activity.id)}>Remove</button>
                </div>
              ))}
            </li>
          ))}
        </ol>
      ))}
      <div className="hs-files">
        {project && <button type="button" className="btn-link" onClick={() => downloadTextFile(`${project.event.name.replace(/[^\p{L}\p{N}]+/gu, '-').toLowerCase()}.waymark.json`, serializeDocument(project), 'application/json')}>Save as file</button>}
        <button type="button" className="btn-link" onClick={() => file.current?.click()}>Open event file</button>
        {project && (confirming === 'event' ? (
          <span className="hs-row"><button type="button" className="btn btn-signal" autoFocus onClick={() => { setConfirming(null); writeProgress(project.event.id, {}); void remove(project.event.id).then(() => setMessage(`Deleted "${project.event.name}".`)); }}>Yes, delete this event</button><button type="button" className="btn" onClick={() => setConfirming(null)}>Keep</button></span>
        ) : <button type="button" className="btn-link" onClick={() => setConfirming('event')}>Delete event</button>)}
        <input ref={file} type="file" accept=".json,application/json" className="sr-only" tabIndex={-1} aria-label="Event file" onChange={(e) => { const chosen = e.target.files?.[0]; e.target.value = ''; if (chosen) void open(chosen); }} />
      </div>
      {project && <p className="pr-note">This event is stored in this browser only. To use it on another device, save it as a file and open it there.</p>}
    </>
  );
}

function Problems({ problems }: { readonly problems: readonly string[] }) {
  if (problems.length === 0) return null;
  return <ul className="hs-problems" role="alert">{problems.map((problem) => <li key={problem}>{problem}</li>)}</ul>;
}

function useFirstField() {
  const ref = useRef<HTMLInputElement>(null);
  useEffect(() => ref.current?.focus(), []);
  return ref;
}

function EventForm({ project, cancel, submit }: { readonly project: ProjectDocument | null; readonly cancel: () => void; readonly submit: (details: EventDetails) => Promise<readonly string[]> }) {
  const [details, setDetails] = useState<EventDetails>(() => {
    if (project) return detailsOf(project);
    const day = toLocal(new Date().toISOString()).slice(0, 10);
    return { name: '', description: '', start: `${day}T09:00`, end: `${day}T17:00` };
  });
  const [problems, setProblems] = useState<readonly string[]>([]);
  const first = useFirstField();
  const set = (change: Partial<EventDetails>) => setDetails((before) => ({ ...before, ...change }));
  return (
    <form className="hs-form" noValidate onSubmit={(e) => { e.preventDefault(); void submit(details).then(setProblems); }}>
      <h1>{project ? 'Change event' : 'Create event'}</h1>
      <Problems problems={problems} />
      <div className="field"><label htmlFor="ev-name">Name</label><input ref={first} id="ev-name" className="input" maxLength={80} value={details.name} onChange={(e) => set({ name: e.target.value })} /></div>
      <div className="field"><label htmlFor="ev-about">What is it about? (optional)</label><textarea id="ev-about" className="textarea" rows={3} maxLength={400} value={details.description} onChange={(e) => set({ description: e.target.value })} /></div>
      <div className="hs-times">
        <div className="field"><label htmlFor="ev-start">Starts</label><input id="ev-start" type="datetime-local" className="input" value={details.start} onChange={(e) => set({ start: e.target.value })} /></div>
        <div className="field"><label htmlFor="ev-end">Ends</label><input id="ev-end" type="datetime-local" className="input" value={details.end} onChange={(e) => set({ end: e.target.value })} /></div>
      </div>
      <p className="pr-note">The event takes place on the RVCE campus and is stored in this browser.</p>
      <div className="hs-bar"><button type="submit" className="btn btn-signal">{project ? 'Save changes' : 'Create event'}</button><button type="button" className="btn" onClick={cancel}>Cancel</button></div>
    </form>
  );
}

function ActivityForm({ project, activity, anyTime, cancel, submit }: { readonly project: ProjectDocument; readonly activity: Activity | null; readonly anyTime: boolean; readonly cancel: () => void; readonly submit: (draft: ActivityDraft) => Promise<readonly string[]> }) {
  const { start, end } = detailsOf(project);
  const hourLater = toLocal(new Date(Math.min(Date.parse(project.event.startsAt) + 3_600_000, Date.parse(project.event.endsAt))).toISOString());
  const [draft, setDraft] = useState<ActivityDraft>(() => activity ? draftOf(project.event, activity) : { title: '', instructions: '', destinationId: '', time: anyTime ? null : { start, end: hourLater } });
  const [problems, setProblems] = useState<readonly string[]>([]);
  const first = useFirstField();
  const set = (change: Partial<ActivityDraft>) => setDraft((before) => ({ ...before, ...change }));
  return (
    <form className="hs-form" noValidate onSubmit={(e) => { e.preventDefault(); void submit(draft).then(setProblems); }}>
      <h1>{activity ? 'Change activity' : anyTime ? 'Add task' : 'Add activity'}</h1>
      <Problems problems={problems} />
      <div className="field"><label htmlFor="ac-name">Name</label><input ref={first} id="ac-name" className="input" maxLength={80} value={draft.title} onChange={(e) => set({ title: e.target.value })} /></div>
      <div className="field"><label htmlFor="ac-what">What should people do?</label><textarea id="ac-what" className="textarea" rows={3} maxLength={400} value={draft.instructions} onChange={(e) => set({ instructions: e.target.value })} /></div>
      <div className="field"><label htmlFor="ac-place">Place</label>
        <select id="ac-place" className="select" value={draft.destinationId} onChange={(e) => set({ destinationId: e.target.value })}>
          <option value="">Choose a place</option>
          {[...CAMPUS_PLACES].sort((a, b) => a.name.localeCompare(b.name)).map((place) => <option key={place.id} value={place.id}>{place.name}</option>)}
        </select>
      </div>
      <label className="hs-check"><input type="checkbox" checked={draft.time === null} onChange={(e) => set({ time: e.target.checked ? null : { start, end: hourLater } })} /> Any time during the event</label>
      {draft.time && (
        <div className="hs-times">
          <div className="field"><label htmlFor="ac-start">Starts</label><input id="ac-start" type="datetime-local" className="input" min={start} max={end} value={draft.time.start} onChange={(e) => set({ time: { start: e.target.value, end: draft.time?.end ?? '' } })} /></div>
          <div className="field"><label htmlFor="ac-end">Ends</label><input id="ac-end" type="datetime-local" className="input" min={start} max={end} value={draft.time.end} onChange={(e) => set({ time: { start: draft.time?.start ?? '', end: e.target.value } })} /></div>
        </div>
      )}
      <div className="hs-bar"><button type="submit" className="btn btn-signal">{activity ? 'Save changes' : 'Add'}</button><button type="button" className="btn" onClick={cancel}>Cancel</button></div>
    </form>
  );
}

function ProgressPage(props: PageProps) {
  const { current } = props;
  const event = current?.event;
  const [progress, setProgress] = useState<Progress>({});
  useEffect(() => setProgress(event ? readProgress(event.id) : {}), [event?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!event) return <div className="pr-empty"><h1>No event yet</h1><a className="btn btn-primary" href={HREF.activities}>Create event</a></div>;
  const activities = inOrder(event);
  const count = countOf(activities.map(({ id }) => id), progress);
  return (
    <>
      <EventTitle {...props} />
      <p className="pr-demo" role="note"><strong>Only this browser is counted.</strong> What people tick on their own phones does not arrive here, and a tick does not prove that someone was there.</p>
      {activities.length === 0 ? <div className="pr-empty"><h2>No activities yet</h2><a className="btn btn-primary" href={HREF.activities}>Add activity</a></div> : (
        <>
          <div className="pr-progress"><span role="status">{count.done} of {count.total} completed</span><progress max={count.total} value={count.done} aria-label="Completed" /></div>
          <ol className="hs-list">
            {activities.map((activity) => {
              const state: TaskState = progress[activity.id] ?? 'todo';
              return <li key={activity.id} data-state={state}><div className="hs-item"><strong>{activity.title}</strong><span>{placeOf(event, activity)} · {whenOf(event, activity)}</span></div><span className="tk-state">{STATE_LABEL[state]}</span></li>;
            })}
          </ol>
          {(count.done > 0 || count.doing > 0) && <button type="button" className="btn-link" onClick={() => { writeProgress(event.id, {}); setProgress({}); }}>Reset progress</button>}
        </>
      )}
    </>
  );
}
