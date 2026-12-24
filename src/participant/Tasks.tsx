import { useEffect, useState } from 'react';
import type { Activity, EventConfig } from '../contracts';
import { AppBar, PARTICIPANT_LINKS } from '../app/AppBar';
import { inOrder, isCampusEvent } from '../events/campus-events';
import { eventDates, madeUp, placeOf, whenOf } from '../events/format';
import { askGuide } from '../events/handoff';
import { countOf, readProgress, withState, writeProgress, type Progress, type TaskState } from '../events/progress';
import { useEvents } from '../events/useEvents';

export const STATE_LABEL: Readonly<Record<TaskState, string>> = { todo: 'Not started', doing: 'In progress', done: 'Completed' };

function goTo(event: EventConfig, activity: Activity) {
  const destination = event.destinations.find(({ id }) => id === activity.destinationId);
  if (isCampusEvent(event)) {
    window.location.hash = `#/explore/${destination?.nodeId ?? ''}`;
    return;
  }
  askGuide({ destinationId: activity.destinationId, tab: 'route' });
  window.location.hash = `#/go/${event.id}/at/${event.checkpoints.find(({ id }) => id === 'cp-registration')?.id ?? event.checkpoints[0]?.id ?? ''}`;
}

export function Tasks() {
  const { events, current, choose } = useEvents();
  const event = current?.event ?? null;
  const [progress, setProgress] = useState<Progress>({});
  const [openId, setOpenId] = useState<string | null>(null);
  const [stored, setStored] = useState(true);

  useEffect(() => {
    setProgress(event ? readProgress(event.id) : {});
    setOpenId(null);
  }, [event?.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const update = (next: Progress) => {
    if (!event) return;
    setProgress(next);
    setStored(writeProgress(event.id, next));
  };

  const activities = event ? inOrder(event).filter((activity) => activity.status === 'scheduled') : [];
  const count = countOf(activities.map(({ id }) => id), progress);

  return (
    <div className="pr-page">
      <AppBar role="Participant" links={PARTICIPANT_LINKS} current="#/tasks" other={{ href: '#/host', label: 'Host' }} />
      <main className="pr-main">
        {events === null ? (
          <p role="status">Loading tasks…</p>
        ) : !event ? (
          <div className="pr-empty">
            <h1>No tasks yet</h1>
            <p>Tasks appear here when an event has been created in this browser.</p>
            <a className="btn btn-primary" href="#/explore">Explore the campus</a>
          </div>
        ) : (
          <>
            <div className="pr-title">
              <h1>{event.name}</h1>
              <p>{eventDates(event)}</p>
              {event.description && isCampusEvent(event) && <p>{event.description}</p>}
              {events.length > 1 && (
                <div className="field pr-choose">
                  <label htmlFor="tasks-event">Event</label>
                  <select id="tasks-event" className="select" value={event.id} onChange={(e) => choose(e.target.value)}>
                    {events.map((each) => <option key={each.event.id} value={each.event.id}>{each.event.name}</option>)}
                  </select>
                </div>
              )}
            </div>
            {event.origin.kind === 'demonstration' && (
              <p className="pr-demo" role="note"><strong>Made-up example.</strong> {madeUp(event)}</p>
            )}

            {activities.length === 0 ? (
              <div className="pr-empty">
                <h2>Nothing to do yet</h2>
                <p>The host has not added any activities.</p>
              </div>
            ) : (
              <>
                <div className="pr-progress">
                  <span role="status">{count.done} of {count.total} completed</span>
                  <progress max={count.total} value={count.done} aria-label="Completed tasks" />
                </div>
                <ol className="tk-list">
                  {activities.map((activity) => {
                    const state: TaskState = progress[activity.id] ?? 'todo';
                    const open = openId === activity.id;
                    return (
                      <li key={activity.id} data-state={state}>
                        <button type="button" className="tk-head" aria-expanded={open} onClick={() => setOpenId(open ? null : activity.id)}>
                          <span className="tk-mark" aria-hidden="true" />
                          <span className="tk-text">
                            <strong>{activity.title}</strong>
                            <span>{placeOf(event, activity)} · {whenOf(event, activity)}</span>
                          </span>
                          <span className="tk-state">{STATE_LABEL[state]}</span>
                        </button>
                        {open && (
                          <div className="tk-body">
                            <p>{activity.description ?? 'No instructions were given.'}</p>
                            <div className="tk-actions">
                              <button type="button" className="btn btn-signal" onClick={() => {
                                if (state === 'todo') update(withState(progress, activity.id, 'doing'));
                                goTo(event, activity);
                              }}>Directions</button>
                              {state !== 'done' ? (
                                <button type="button" className="btn btn-primary" onClick={() => update(withState(progress, activity.id, 'done'))}>Mark as completed</button>
                              ) : (
                                <button type="button" className="btn" onClick={() => update(withState(progress, activity.id, 'todo'))}>Not completed after all</button>
                              )}
                            </div>
                          </div>
                        )}
                      </li>
                    );
                  })}
                </ol>
                <div className="pr-note">
                  <span>{stored ? 'Your ticks stay in this browser. The host does not receive them.' : 'This browser does not allow saving, so your ticks are lost when you close the page.'}</span>
                  {(count.done > 0 || count.doing > 0) && <button type="button" className="btn-link" onClick={() => update({})}>Start over</button>}
                </div>
              </>
            )}
            {!isCampusEvent(event) && (
              <button type="button" className="tk-pass" onClick={() => {
                askGuide({ tab: 'team' });
                window.location.hash = '#/go';
              }}>
                <strong>Have a team pass?</strong>
                <span>Open it to see your team&apos;s workspace and meeting point</span>
              </button>
            )}
          </>
        )}
      </main>
    </div>
  );
}
