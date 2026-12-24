import { test, expect, vi } from 'vitest';
import { createDataService } from '../../src/services';
import { project } from '../fixtures/independent';

test('production local project store rejects damaged saved data', async () => {
  const records = new Map<string, string>();
  const storage: Storage = {
    get length() {
      return records.size;
    },
    key: (i) => [...records.keys()][i] ?? null,
    getItem: (key) => records.get(key) ?? null,
    setItem: (k, v) => {
      records.set(k, v);
    },
    clear: () => records.clear(),
    removeItem: (k) => {
      records.delete(k);
    },
  };
  vi.stubGlobal('localStorage', storage);
  vi.stubGlobal('window', { localStorage: storage });
  try {
    const service = createDataService();
    expect(service.capabilities).toMatchObject({
      mode: 'local',
      serverAuthorization: false,
      sharedAcrossDevices: false,
    });
    const p = project();
    expect((await service.projects.save(p)).ok).toBe(true);
    expect(await service.projects.load(p.event.id)).toMatchObject({ ok: true, value: { project: p } });
    const keys = [...records].filter(([, text]) => text.includes('Canary amber')).map(([k]) => k);
    expect(keys.length).toBeGreaterThan(0);
    for (const k of keys) storage.setItem(k, '{');
    expect(await createDataService().projects.load(p.event.id)).toMatchObject({
      ok: false,
      error: { code: 'unreadable' },
    });
  } finally {
    vi.unstubAllGlobals();
  }
});
