import { describe, expect, it, vi } from 'vitest';
import { createRestEntityApi, createStateEntityApi, EntityResponseError } from './entityClient';
import type { ModuleStateStore } from './host';

type Note = { id: string; title: string; updatedAt?: string; createdAt?: string };

function createMockStore(
  opts: {
    available?: boolean;
    localInitial?: Record<string, unknown>;
    readCloud?: <T = unknown>(key: string, signal?: AbortSignal) => Promise<T | null>;
    writeCloud?: (key: string, value: unknown, signal?: AbortSignal) => Promise<boolean>;
  } = {},
) {
  const local = new Map<string, unknown>(Object.entries(opts.localInitial ?? {}));
  const cloud = new Map<string, unknown>();
  let available = opts.available ?? true;

  const store: ModuleStateStore = {
    get available() {
      return available;
    },
    getLocal<T>(key: string, fallback: T): T {
      return local.has(key) ? (local.get(key) as T) : fallback;
    },
    setLocal<T>(key: string, value: T): void {
      local.set(key, value);
    },
    removeLocal(key: string): void {
      local.delete(key);
    },
    async readCloud<T = unknown>(key: string, signal?: AbortSignal): Promise<T | null> {
      if (opts.readCloud) return opts.readCloud<T>(key, signal);
      return cloud.has(key) ? (cloud.get(key) as T) : null;
    },
    async writeCloud(key: string, value: unknown, signal?: AbortSignal): Promise<boolean> {
      if (opts.writeCloud) return opts.writeCloud(key, value, signal);
      cloud.set(key, value);
      return true;
    },
    async deleteCloud(key: string): Promise<boolean> {
      return cloud.delete(key);
    },
    scheduleWrite(key: string, value: unknown): void {
      cloud.set(key, value);
    },
    hydrate() {
      return () => {};
    },
    async keys(): Promise<string[]> {
      return [...cloud.keys()];
    },
  };

  return {
    store,
    local,
    cloud,
    setAvailable(next: boolean) {
      available = next;
    },
  };
}

describe('createStateEntityApi (F035 race & durability guarantees)', () => {
  it('does not abort shared hydration when a single caller aborts its signal', async () => {
    let resolveRead!: (value: Note[] | null) => void;
    const readSignals: Array<AbortSignal | undefined> = [];
    const { store } = createMockStore({
      readCloud: (_key, signal) => {
        readSignals.push(signal);
        return new Promise((resolve) => {
          resolveRead = resolve as (value: Note[] | null) => void;
        });
      },
    });
    const api = createStateEntityApi<Note>(store, 'Note');

    const ctrlA = new AbortController();
    const callA = api.list({ signal: ctrlA.signal });
    const callB = api.list();

    ctrlA.abort();
    await expect(callA).rejects.toMatchObject({ name: 'AbortError' });

    resolveRead([{ id: 'n1', title: 'Cloud note' }]);
    const pageB = await callB;
    expect(pageB.items).toEqual([{ id: 'n1', title: 'Cloud note' }]);
    expect(readSignals).toEqual([undefined]);
  });

  it('fails closed on mutations when cloud hydration fails instead of overwriting cloud data', async () => {
    const writeCloud = vi.fn(async () => true);
    let readShouldFail = true;
    const { store } = createMockStore({
      readCloud: async () => {
        if (readShouldFail) throw new Error('503 Service Unavailable');
        return [{ id: 'existing', title: 'Important cloud note' }] as unknown as never;
      },
      writeCloud,
    });
    const api = createStateEntityApi<Note>(store, 'Note');

    // Reads degrade gracefully without marking hydrated.
    expect((await api.list()).total).toBe(0);

    // Mutations must fail closed while unhydrated and cloud is available.
    await expect(api.create({ id: 'n2', title: 'Local' })).rejects.toThrow(/503/);
    expect(writeCloud).not.toHaveBeenCalled();

    // Once cloud recovers, hydration loads existing data and mutations succeed.
    readShouldFail = false;
    const created = await api.create({ id: 'n2', title: 'Local' });
    expect(created.id).toBe('n2');
    expect((await api.list()).items.map((n) => n.id)).toEqual(['n2', 'existing']);
  });

  it('merges offline dirty local mutations safely when cloud later hydrates', async () => {
    const { store, setAvailable } = createMockStore({
      available: false,
      readCloud: async () =>
        [
          { id: 'remote-1', title: 'From cloud', updatedAt: '2026-01-01T00:00:00Z' },
        ] as unknown as never,
    });
    const api = createStateEntityApi<Note>(store, 'Note');

    // Offline create while cloud unavailable.
    const offline = await api.create({ id: 'local-1', title: 'Offline draft' });
    expect(offline.id).toBe('local-1');

    // Cloud comes online: hydration must preserve offline mutation alongside cloud rows.
    setAvailable(true);
    const page = await api.list();
    expect(page.items.map((r) => r.id).sort()).toEqual(['local-1', 'remote-1']);
  });

  it('does not resurrect a record removed offline when cloud later hydrates', async () => {
    const cached = [
      { id: 'gone', title: 'Removed offline', updatedAt: '2026-01-01T00:00:00Z' },
      { id: 'kept', title: 'Kept', updatedAt: '2026-01-01T00:00:00Z' },
    ];
    const { store, setAvailable } = createMockStore({
      available: false,
      localInitial: { 'entity:Note': cached },
      readCloud: async () => cached as unknown as never,
    });
    const api = createStateEntityApi<Note>(store, 'Note');

    await api.remove('gone');
    setAvailable(true);
    const page = await api.list();
    expect(page.items.map((r) => r.id)).toEqual(['kept']);
  });

  it('serializes concurrent create/update/remove mutations so no write is lost', async () => {
    let persisted: Note[] = [];
    const { store } = createMockStore({
      readCloud: async () => [] as unknown as never,
      writeCloud: async (_key, value) => {
        // Introduce async interleaving to expose unsynchronized read-modify-write races.
        await new Promise((r) => setTimeout(r, 5));
        persisted = value as Note[];
        return true;
      },
    });
    const api = createStateEntityApi<Note>(store, 'Note');

    await Promise.all([
      api.create({ id: 'n1', title: 'First' }),
      api.create({ id: 'n2', title: 'Second' }),
      api.create({ id: 'n3', title: 'Third' }),
    ]);

    expect(persisted.map((n) => n.id).sort()).toEqual(['n1', 'n2', 'n3']);
    expect((await api.list()).total).toBe(3);

    await Promise.all([api.update('n1', { title: 'First edited' }), api.remove('n2')]);

    expect(persisted.map((n) => n.id).sort()).toEqual(['n1', 'n3']);
    expect((await api.get('n1')).title).toBe('First edited');
  });

  it('throws and avoids corrupting local state when writeCloud returns false', async () => {
    const { store, local } = createMockStore({
      readCloud: async () => [{ id: 'n1', title: 'Original' }] as unknown as never,
      writeCloud: async () => false,
    });
    const api = createStateEntityApi<Note>(store, 'Note');

    await expect(api.create({ id: 'n2', title: 'Should fail' })).rejects.toThrow(
      /Failed to persist Note/,
    );
    expect((local.get('entity:Note') as Note[]).map((n) => n.id)).toEqual(['n1']);

    await expect(api.update('n1', { title: 'Mutated' })).rejects.toThrow(/Failed to persist Note/);
    expect((await api.get('n1')).title).toBe('Original');

    await expect(api.remove('n1')).rejects.toThrow(/Failed to persist Note/);
    expect((await api.list()).total).toBe(1);
  });

  it('rejects duplicate ids on create', async () => {
    const { store } = createMockStore();
    const api = createStateEntityApi<Note>(store, 'Note');

    await api.create({ id: 'dup-1', title: 'First' });
    await expect(api.create({ id: 'dup-1', title: 'Duplicate' })).rejects.toThrow(
      /Note dup-1 already exists/,
    );
    expect((await api.list()).total).toBe(1);
  });

  it('invalidates hydration when storage availability or account scope resets', async () => {
    let remoteRows: Note[] = [{ id: 'a1', title: 'Account A' }];
    let reads = 0;
    const { store, setAvailable } = createMockStore({
      readCloud: async () => {
        reads += 1;
        return remoteRows as unknown as never;
      },
    });
    const api = createStateEntityApi<Note>(store, 'Note');

    expect((await api.list()).items[0]?.title).toBe('Account A');
    expect(reads).toBe(1);
    expect((await api.list()).items[0]?.title).toBe('Account A');
    expect(reads).toBe(1);

    // Sign out then sign into another account.
    setAvailable(false);
    await api.list();
    remoteRows = [{ id: 'b1', title: 'Account B' }];
    setAvailable(true);

    expect((await api.list()).items[0]?.title).toBe('Account B');
    expect(reads).toBe(2);
  });

  it('retries hydration when cloud read returns null instead of locking onto empty local state', async () => {
    let remote: Note[] | null = null;
    let reads = 0;
    const { store } = createMockStore({
      readCloud: async () => {
        reads += 1;
        return remote as unknown as never;
      },
    });
    const api = createStateEntityApi<Note>(store, 'Note');

    expect((await api.list()).total).toBe(0);
    expect(reads).toBe(1);

    remote = [{ id: 'c1', title: 'Recovered' }];
    expect((await api.list()).items.map((n) => n.id)).toEqual(['c1']);
    expect(reads).toBe(2);
  });
});

describe('createRestEntityApi response schema', () => {
  const noteSchema = {
    parse(input: unknown): Note {
      const value = input as { id?: unknown; title?: unknown };
      if (typeof value?.id !== 'string' || typeof value.title !== 'string') {
        throw Object.assign(new Error('bad'), {
          issues: [{ path: ['title'], code: 'invalid_type' }],
        });
      }
      return input as Note;
    },
  };
  const json = (body: unknown) => new Response(JSON.stringify(body), { status: 200 });

  it('rejects a malformed record with a typed error that names paths, not values', async () => {
    const fetchFn = vi.fn().mockResolvedValue(json({ id: 'n1', title: 5 }));
    const api = createRestEntityApi<Note>(fetchFn, 'Note', '/api/ext/x/notes', {
      schema: noteSchema,
    });
    await expect(api.get('n1')).rejects.toMatchObject({
      name: 'EntityResponseError',
      code: 'invalid-response',
      issues: 'title:invalid_type',
    });
  });

  it('validates every item of a page and of a bare array', async () => {
    const page = {
      items: [{ id: 'a', title: 't' }, { id: 'b' }],
      total: 2,
      page: 1,
      size: 25,
      hasMore: false,
    };
    const api = createRestEntityApi<Note>(vi.fn().mockResolvedValue(json(page)), 'Note', '/n', {
      schema: noteSchema,
    });
    await expect(api.list()).rejects.toBeInstanceOf(EntityResponseError);
    const array = createRestEntityApi<Note>(
      vi.fn().mockResolvedValue(json([{ id: 'a', title: 't' }])),
      'Note',
      '/n',
      { schema: noteSchema },
    );
    await expect(array.list()).resolves.toMatchObject({ total: 1 });
  });

  it('behaves as before without a schema', async () => {
    const api = createRestEntityApi<Note>(
      vi.fn().mockResolvedValue(json({ id: 'a', title: 5 })),
      'Note',
      '/n',
    );
    await expect(api.get('a')).resolves.toEqual({ id: 'a', title: 5 });
  });
});
