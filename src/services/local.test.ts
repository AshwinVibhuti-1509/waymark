import { describe, expect, it, vi } from 'vitest';
import { minimalProject } from '../../tests/fixtures';
import { asId, type EventId, type TeamId } from '../contracts';
import { createTeamPass, publishProject, serializeDocument } from '../core';
import { createLocalDataService, type LocalEnvironment } from './local';

const id = asId<EventId>('smoke-test');
const project = minimalProject();
const published = (() => {
  const result = publishProject(project, '2027-02-01T10:00:00Z');
  if (!result.ok) throw new Error('fixture must publish');
  return result.value.document;
})();

class MemoryStorage implements Storage {
  readonly #items = new Map<string, string>();
  get length() { return this.#items.size; }
  key(i: number) { return [...this.#items.keys()][i] ?? null; }
  getItem(key: string) { return this.#items.get(key) ?? null; }
  setItem(key: string, value: string) { this.#items.set(key, value); }
  removeItem(key: string) { this.#items.delete(key); }
  clear() { this.#items.clear(); }
}

function setup(overrides: Partial<LocalEnvironment> = {}) {
  const storage = new MemoryStorage();
  const fetch = vi.fn(async (_url: string) => new Response('', { status: 404 }));
  const service = createLocalDataService({
    storage: () => storage,
    fetch,
    now: () => new Date('2027-01-05T10:00:00Z'),
    eventsUrl: '/events/',
    ...overrides,
  });
  return { storage, fetch, service };
}

const json = (body: string, status = 200) => async () => new Response(body, { status, headers: { 'content-type': 'application/json' } });

describe('projects', () => {
  it('save, list, load and remove', async () => {
    const { service } = setup();
    expect(await service.projects.load(id)).toEqual({ ok: false, error: { code: 'not-found' } });
    const summary = { eventId: id, name: 'Smoke test venue', savedAt: '2027-01-05T10:00:00.000Z' };
    expect(await service.projects.save(project)).toEqual({ ok: true, value: summary });
    expect(await service.projects.list()).toEqual({ ok: true, value: [summary] });
    expect(await service.projects.load(id)).toEqual({ ok: true, value: { project, issues: [] } });
    await service.projects.remove(id);
    expect(await service.projects.list()).toEqual({ ok: true, value: [] });
  });

  it('a damaged project is still listed, and loading it reports the damage', async () => {
    const { service, storage } = setup();
    await service.projects.save(project);
    const key = storage.key(0)!;
    storage.setItem(key, storage.getItem(key)!.slice(0, 500));
    expect(await service.projects.list()).toMatchObject({ ok: true, value: [{ name: 'Smoke test venue' }] });
    expect(await service.projects.load(id)).toMatchObject({ ok: false, error: { code: 'unreadable', issues: [{ code: 'malformed-json' }] } });
  });

  it('an unusable project does not replace the saved one', async () => {
    const { service } = setup();
    await service.projects.save(project);
    const broken = { ...project, event: { ...project.event, name: '' } };
    expect(await service.projects.save(broken)).toMatchObject({ ok: false, error: { code: 'unreadable' } });
    expect(await service.projects.load(id)).toMatchObject({ ok: true, value: { project } });
  });

  it('ignores entries that belong to something else', async () => {
    const { service, storage } = setup();
    storage.setItem('other-app', '{}');
    storage.setItem('waymark:project:x', 'nonsense');
    expect(await service.projects.list()).toEqual({ ok: true, value: [] });
  });

  it.each([
    ['QuotaExceededError', 'storage-full'],
    ['SecurityError', 'storage-unavailable'],
  ])('%s becomes %s', async (name, code) => {
    const { service } = setup({ storage: () => { throw new DOMException('refused', name); } });
    expect(await service.projects.save(project)).toEqual({ ok: false, error: { code } });
  });
});

describe('published events', () => {
  it('come from this browser first, then from the deployment', async () => {
    const { service, fetch } = setup({});
    fetch.mockImplementation(json(serializeDocument(published)));
    expect(await service.events.load(id)).toEqual({ ok: true, value: published });
    expect(fetch).toHaveBeenCalledWith('/events/smoke-test.json');
    fetch.mockClear();
    await service.events.publish(published);
    expect(await service.events.load(id)).toEqual({ ok: true, value: published });
    expect(fetch).not.toHaveBeenCalled();
  });

  it('are still fetched when storage is blocked', async () => {
    const { service } = setup({
      storage: () => { throw new DOMException('blocked', 'SecurityError'); },
      fetch: json(serializeDocument(published)),
    });
    expect(await service.events.load(id)).toEqual({ ok: true, value: published });
  });

  it.each<[string, LocalEnvironment['fetch'], string]>([
    ['missing file', async () => new Response('', { status: 404 }), 'not-found'],
    ['app page instead of a file', async () => new Response('<html>', { headers: { 'content-type': 'text/html' } }), 'not-found'],
    ['server error', async () => new Response('', { status: 500 }), 'network'],
    ['offline', async () => { throw new TypeError('offline'); }, 'network'],
    ['not an event', json('{}'), 'unreadable'],
    ['another event', json(serializeDocument({ ...published, event: { ...published.event, id: asId<EventId>('other') } })), 'not-found'],
    ['inconsistent event', json(serializeDocument({ ...published, event: { ...published.event, venue: { ...published.event.venue, nodes: [] } } })), 'unreadable'],
  ])('%s', async (_name, fetch, code) => {
    expect(await setup({ fetch }).service.events.load(id)).toMatchObject({ ok: false, error: { code } });
  });

  it('never turn a malformed id into a request', async () => {
    const { service, fetch } = setup();
    expect(await service.events.load(asId<EventId>('../secret'))).toMatchObject({ error: { code: 'not-found' } });
    expect(fetch).not.toHaveBeenCalled();
  });
});

it('holds one team pass per event', async () => {
  const { service } = setup();
  const pass = createTeamPass(project, asId<TeamId>('team-one'))!.pass;
  expect(await service.teamPass.current(id)).toEqual({ ok: true, value: null });
  await service.teamPass.hold(pass);
  expect(await service.teamPass.current(id)).toEqual({ ok: true, value: pass });
  await service.teamPass.discard(id);
  expect(await service.teamPass.current(id)).toEqual({ ok: true, value: null });
});

it('claims no more than it does', () => {
  expect(setup().service.capabilities).toEqual({ mode: 'local', storage: 'this-browser', sharedAcrossDevices: false, serverAuthorization: false });
});
