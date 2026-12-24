/** What someone has ticked off in this browser. It is never sent anywhere and proves nothing. */
export type TaskState = 'todo' | 'doing' | 'done';
export type Progress = Readonly<Record<string, Exclude<TaskState, 'todo'>>>;

const KEY = 'waymark:progress:';

export function readProgress(eventId: string): Progress {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(KEY + eventId) ?? '{}');
    if (typeof value !== 'object' || value === null || Array.isArray(value)) return {};
    return Object.fromEntries(Object.entries(value).filter((entry): entry is [string, 'doing' | 'done'] => entry[1] === 'doing' || entry[1] === 'done'));
  } catch {
    return {};
  }
}

/** Returns false if this browser does not store anything. */
export function writeProgress(eventId: string, progress: Progress): boolean {
  try {
    if (Object.keys(progress).length === 0) window.localStorage.removeItem(KEY + eventId);
    else window.localStorage.setItem(KEY + eventId, JSON.stringify(progress));
    return true;
  } catch {
    return false;
  }
}

export function withState(progress: Progress, id: string, state: TaskState): Progress {
  const { [id]: _old, ...rest } = progress;
  return state === 'todo' ? rest : { ...rest, [id]: state };
}

export function countOf(ids: readonly string[], progress: Progress): { readonly done: number; readonly doing: number; readonly total: number } {
  return {
    total: ids.length,
    done: ids.filter((id) => progress[id] === 'done').length,
    doing: ids.filter((id) => progress[id] === 'doing').length,
  };
}
