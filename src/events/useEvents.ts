import { useCallback, useEffect, useMemo, useState } from 'react';
import { asId, type EventConfig, type EventId, type ProjectDocument } from '../contracts';
import { createDataService } from '../services';
import { isCampusEvent, onCurrentCampus } from './campus-events';
import { EXAMPLE_EVENT } from './example-event';

export const DEMO_EVENT_ID = asId<EventId>('kinetica-2027');
const CURRENT = 'waymark:current-event';

export interface KnownEvent {
  readonly event: EventConfig;
  /** null for the bundled examples, which cannot be changed here. */
  readonly project: ProjectDocument | null;
}

function readCurrent(): string | null {
  try {
    return window.localStorage.getItem(CURRENT);
  } catch {
    return null;
  }
}

/** The events made in this browser, newest first, then the examples. */
export function useEvents() {
  const service = useMemo(() => createDataService(), []);
  const [events, setEvents] = useState<readonly KnownEvent[] | null>(null);
  const [currentId, setCurrentId] = useState<string | null>(readCurrent);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void (async () => {
      const own: KnownEvent[] = [];
      const list = await service.projects.list();
      for (const summary of list.ok ? list.value : []) {
        const loaded = await service.projects.load(summary.eventId);
        if (!loaded.ok || !isCampusEvent(loaded.value.project.event)) continue;
        const { project, dropped } = onCurrentCampus(loaded.value.project);
        own.push({ event: project.event, project });
        if (dropped.length > 0 && active) setNotice(`These need a new place, because theirs is no longer on the map: ${dropped.join(', ')}.`);
      }
      const demo = await service.events.load(DEMO_EVENT_ID);
      if (!active) return;
      setEvents([...own, { event: EXAMPLE_EVENT, project: null }, ...(demo.ok ? [{ event: demo.value.event, project: null }] : [])]);
    })();
    return () => {
      active = false;
    };
  }, [service]);

  const choose = useCallback((id: string) => {
    setCurrentId(id);
    try {
      window.localStorage.setItem(CURRENT, id);
    } catch {
      // The choice then lasts until the page is closed.
    }
  }, []);

  /** Stores the event first, so that the screen never shows something that would be lost. */
  const save = useCallback(
    async (project: ProjectDocument): Promise<string | null> => {
      const saved = await service.projects.save(project);
      if (!saved.ok) {
        return saved.error.code === 'storage-full' ? 'This browser has no space left.' : 'This browser does not allow saving. Private windows often do not.';
      }
      setEvents((known) => [{ event: project.event, project }, ...(known ?? []).filter(({ event }) => event.id !== project.event.id)]);
      choose(project.event.id);
      return null;
    },
    [choose, service],
  );

  const remove = useCallback(
    async (id: EventId) => {
      const removed = await service.projects.remove(id);
      if (removed.ok) setEvents((known) => (known ?? []).filter(({ event }) => event.id !== id));
    },
    [service],
  );

  const current = events?.find(({ event }) => event.id === currentId) ?? events?.[0] ?? null;
  return { events, current, notice, choose, save, remove };
}
