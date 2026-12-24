import {
  ID_PATTERN,
  LIMITS,
  type EventId,
  type ProjectSummary,
  type PublishedEventDocument,
  type ServiceError,
  type ServiceResult,
  type ValidationIssue,
  type WaymarkDataService,
  type WaymarkDocument,
} from '../contracts';
import { parseProject, parsePublishedEvent, parseTeamPass, serializeDocument } from '../core';

/** What the local service needs from its surroundings; tests supply their own. */
export interface LocalEnvironment {
  /** A function because merely reading `window.localStorage` throws where storage is blocked. */
  readonly storage: () => Storage;
  readonly fetch: (url: string) => Promise<Response>;
  readonly now: () => Date;
  /** Folder of the static event files, ending in "/". */
  readonly eventsUrl: string;
}

const PROJECT = 'waymark:project:';
const EVENT = 'waymark:event:';
const TEAM_PASS = 'waymark:team-pass:';

export function createLocalDataService(environment: LocalEnvironment): WaymarkDataService {
  const { storage, now, eventsUrl } = environment;

  return {
    capabilities: {
      mode: 'local',
      storage: 'this-browser',
      sharedAcrossDevices: false,
      serverAuthorization: false,
    },

    projects: {
      list: async () =>
        attempt(() => {
          const store = storage();
          const summaries: ProjectSummary[] = [];
          for (let i = 0; i < store.length; i += 1) {
            const key = store.key(i);
            if (!key?.startsWith(PROJECT)) continue;
            const saved = splitProject(store.getItem(key) ?? '');
            if (saved) summaries.push({ eventId: key.slice(PROJECT.length) as EventId, ...saved.summary });
          }
          return success(summaries.sort((a, b) => (a.savedAt < b.savedAt ? 1 : a.savedAt > b.savedAt ? -1 : 0)));
        }),

      load: async (eventId) =>
        attempt(() => {
          const stored = storage().getItem(PROJECT + eventId);
          if (stored === null) return failure({ code: 'not-found' });
          const parsed = parseProject(splitProject(stored)?.text ?? '');
          return parsed.ok
            ? success({ project: parsed.document, issues: parsed.issues })
            : failure({ code: 'unreadable', issues: parsed.issues });
        }),

      save: async (project) =>
        attempt(() => {
          const text = serializeDocument(project);
          // Never replace a good copy with one that could not be opened again.
          const readable = parseProject(text);
          if (!readable.ok) return failure({ code: 'unreadable', issues: readable.issues });
          const summary = { name: project.event.name, savedAt: now().toISOString() };
          storage().setItem(PROJECT + project.event.id, `${JSON.stringify(summary)}\n${text}`);
          return success({ eventId: project.event.id, ...summary });
        }),

      remove: async (eventId) => attempt(() => remove(PROJECT + eventId)),
    },

    events: {
      load: async (eventId) => {
        const here = attempt(() => success(storage().getItem(EVENT + eventId)));
        if (here.ok && here.value !== null) return readEvent(here.value, eventId);
        // Blocked storage must not stop an attendee from opening a deployed event.
        return fetchEvent(eventId);
      },
      publish: async (document) => attempt(() => store(EVENT + document.event.id, document, parsePublishedEvent)),
    },

    teamPass: {
      current: async (eventId) =>
        attempt(() => {
          const stored = storage().getItem(TEAM_PASS + eventId);
          if (stored === null) return success(null);
          const parsed = parseTeamPass(stored);
          return parsed.ok
            ? success(parsed.document.pass)
            : failure({ code: 'unreadable', issues: parsed.issues });
        }),
      hold: async (pass) =>
        attempt(() =>
          store(TEAM_PASS + pass.eventId, { format: 'waymark.team-pass', schemaVersion: 1, pass }, parseTeamPass),
        ),
      discard: async (eventId) => attempt(() => remove(TEAM_PASS + eventId)),
    },
  };

  function store(
    key: string,
    document: WaymarkDocument,
    parse: (text: string) => { readonly ok: boolean; readonly issues: readonly ValidationIssue[] },
  ): ServiceResult<null> {
    const text = serializeDocument(document);
    const readable = parse(text);
    if (!readable.ok) return failure({ code: 'unreadable', issues: readable.issues });
    storage().setItem(key, text);
    return success(null);
  }

  function remove(key: string): ServiceResult<null> {
    storage().removeItem(key);
    return success(null);
  }

  async function fetchEvent(eventId: EventId): Promise<ServiceResult<PublishedEventDocument>> {
    if (eventId.length > LIMITS.idLength || !ID_PATTERN.test(eventId)) return failure({ code: 'not-found' });
    let response: Response;
    let text: string;
    try {
      response = await environment.fetch(`${eventsUrl}${eventId}.json`);
      text = await response.text();
    } catch {
      return failure({ code: 'network' });
    }
    // Development servers answer a missing file with the app's own HTML page.
    const isJson = response.headers.get('content-type')?.includes('json') ?? false;
    if (response.status === 404 || (response.ok && !isJson)) return failure({ code: 'not-found' });
    if (!response.ok) return failure({ code: 'network' });
    return readEvent(text, eventId);
  }
}

function readEvent(text: string, eventId: EventId): ServiceResult<PublishedEventDocument> {
  const parsed = parsePublishedEvent(text);
  if (!parsed.ok) return failure({ code: 'unreadable', issues: parsed.issues });
  // An attendee cannot repair an inconsistent event, so it counts as unreadable.
  const errors = parsed.issues.filter((issue) => issue.severity === 'error');
  if (errors.length > 0) return failure({ code: 'unreadable', issues: errors });
  return parsed.document.event.id === eventId ? success(parsed.document) : failure({ code: 'not-found' });
}

/**
 * A stored project is one line of summary followed by the document, so that a project
 * whose document is damaged is still listed and its damage can be reported.
 */
function splitProject(stored: string): { summary: Omit<ProjectSummary, 'eventId'>; text: string } | null {
  const end = stored.indexOf('\n');
  if (end < 0) return null;
  try {
    const summary: unknown = JSON.parse(stored.slice(0, end));
    if (typeof summary !== 'object' || summary === null) return null;
    if (!('name' in summary) || typeof summary.name !== 'string') return null;
    if (!('savedAt' in summary) || typeof summary.savedAt !== 'string') return null;
    return { summary: { name: summary.name, savedAt: summary.savedAt }, text: stored.slice(end + 1) };
  } catch {
    return null;
  }
}

function attempt<T>(action: () => ServiceResult<T>): ServiceResult<T> {
  try {
    return action();
  } catch (error) {
    if (error instanceof DOMException) {
      return failure({ code: error.name === 'QuotaExceededError' ? 'storage-full' : 'storage-unavailable' });
    }
    throw error;
  }
}

function success<T>(value: T): ServiceResult<T> {
  return { ok: true, value };
}

function failure(error: ServiceError): { readonly ok: false; readonly error: ServiceError } {
  return { ok: false, error };
}
