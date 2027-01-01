import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { publishAccountSession, resetAccountSessionForTests } from '@/lib/session/accountSession';
import {
  accountLocalKey,
  deleteAccountCloudValue,
  fetchAccountCloudValue,
  flushAccountCloudHydrationsForTests,
  hydrateFromAccountCloud,
  listAccountCloudKeys,
  readAccountCloudValue,
  readAccountLocalItem,
  resetAccountCloudStorageForTests,
  sanitizeCloudKey,
  scheduleAccountCloudWrite,
  setAccountCloudSyncTestMode,
  writeAccountCloudValue,
  writeAccountCloudVersion,
} from './accountCloudStorage';

type Refusal = number | 'down' | 'lost' | undefined;

/**
 * An in-memory extstorage that enforces the server's 32 KiB cap on a value as
 * sent. `refuse` answers a request with a status, drops it (`down`), or lets
 * it through and drops only the answer (`lost`).
 */
function fakeExtStorage(
  refuse: (key: string, method: string) => Refusal | Promise<Refusal> = () => undefined,
) {
  const rows = new Map<string, string>();
  const requests: string[] = [];
  vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
    const { pathname } = new URL(String(input), 'http://localhost');
    const rawKey = pathname.split('/')[4];
    const method = init?.method ?? 'GET';
    if (rawKey === undefined) {
      requests.push('LIST');
      return new Response(JSON.stringify({ keys: [...rows.keys()] }));
    }
    const key = decodeURIComponent(rawKey);
    requests.push(`${method} ${key}`);
    const refusal = await refuse(key, method);
    if (refusal === 'down') throw new TypeError('network down');
    if (typeof refusal === 'number') return new Response(null, { status: refusal });
    const version = rows.has(key) ? `"${rows.get(key)!.length}"` : '"absent"';
    if (method === 'GET')
      return new Response(`{"value":${rows.get(key) ?? 'null'}}`, { headers: { ETag: version } });
    const expected = new Headers(init?.headers).get('If-Match');
    if (expected && expected !== version) return new Response(null, { status: 412 });
    if (method === 'DELETE') {
      rows.delete(key);
    } else {
      const value = JSON.stringify((JSON.parse(String(init?.body)) as { value: unknown }).value);
      if (new TextEncoder().encode(value).length > 32 * 1024) {
        return new Response(null, { status: 413 });
      }
      rows.set(key, value);
    }
    if (refusal === 'lost') throw new TypeError('answer lost');
    return new Response(null, { status: 204 });
  });
  const parts = (key: string) => [...rows.keys()].filter((row) => row.startsWith(`${key}:chunk:`));
  const manifest = (key: string) =>
    JSON.parse(rows.get(key) ?? 'null') as { lbCloudChunks: number; from?: number } | null;
  return { rows, requests, parts, manifest };
}

function bigValue(lines: number) {
  return {
    id: 'doc',
    notes: Array.from({ length: lines }, (_, i) => `سطر ${i} "quoted" \\ 😀 ${'x'.repeat(60)}`),
  };
}

describe('accountCloudStorage', () => {
  beforeEach(() => {
    resetAccountSessionForTests();
    resetAccountCloudStorageForTests();
    vi.useFakeTimers();
  });

  afterEach(() => {
    resetAccountCloudStorageForTests();
    resetAccountSessionForTests();
    vi.restoreAllMocks();
    vi.useRealTimers();
  });

  it('sanitizes arbitrary keys into valid extstorage identifiers', () => {
    expect(sanitizeCloudKey('pivots:tenant/company 1')).toBe('pivots:tenant_company_1');
    expect(sanitizeCloudKey('..')).toBe('default');
    expect(sanitizeCloudKey('')).toBe('default');
  });

  it('rejects a stale manifest and keeps the winning project and its parts', async () => {
    publishAccountSession({ id: 'account-big', anonymous: false });
    setAccountCloudSyncTestMode(true);
    const server = fakeExtStorage();
    const extension = 'erp-price-tags';
    const key = 'project.p1';
    const first = await fetchAccountCloudValue(extension, key);
    expect(first).toMatchObject({ answered: true, version: '"absent"' });
    const winner = bigValue(600);
    expect(await writeAccountCloudVersion(extension, key, winner, '"absent"')).toBe('stored');
    const winningKeys = server.parts(key);
    expect(await writeAccountCloudVersion(extension, key, bigValue(800), '"absent"')).toBe(
      'conflict',
    );
    expect(server.parts(key)).toEqual(winningKeys);
    const read = await fetchAccountCloudValue(extension, key);
    expect(read).toMatchObject({ answered: true, value: winner });
    expect(read.answered && read.version).toBeTruthy();
    expect(
      await writeAccountCloudVersion(
        extension,
        key,
        { id: 'new' },
        read.answered ? read.version! : '',
      ),
    ).toBe('stored');
    expect(server.parts(key)).toHaveLength(0);
  });

  it('does not delete parts belonging to another writer after a collision', async () => {
    publishAccountSession({ id: 'account-big', anonymous: false });
    setAccountCloudSyncTestMode(true);
    const server = fakeExtStorage();
    vi.spyOn(crypto, 'getRandomValues').mockImplementation((value) => value);
    const key = 'project.p1';
    const part = key + ':chunk:16';
    server.rows.set(part, '{"id":"rival","data":"mine"}');
    expect(await writeAccountCloudVersion('erp-price-tags', key, bigValue(600), '"absent"')).toBe(
      'conflict',
    );
    expect([...server.rows.keys()]).toEqual([part]);
  });

  it('scopes browser-local keys to the signed-in account and leaves guests on the base key', () => {
    expect(accountLocalKey('erp:views')).toBe('erp:views');
    publishAccountSession({ id: 'guest-1', anonymous: true });
    expect(accountLocalKey('erp:views')).toBe('erp:views');
    publishAccountSession({ id: 'account-a', anonymous: false });
    expect(accountLocalKey('erp:views')).toBe('erp:views@account-a');
    expect(accountLocalKey('erp:views', 'account-b')).toBe('erp:views@account-b');
    expect(accountLocalKey('erp:views', null)).toBe('erp:views');
  });

  it('reads the account copy, falls back to the guest copy, and never reads another account', () => {
    const values = new Map<string, string>([['prefs', 'guest']]);
    const storage = { getItem: (key: string) => values.get(key) ?? null };

    expect(readAccountLocalItem(storage, 'prefs')).toBe('guest');
    publishAccountSession({ id: 'account-a', anonymous: false });
    expect(readAccountLocalItem(storage, 'prefs')).toBe('guest');

    values.set('prefs@account-a', 'mine');
    expect(readAccountLocalItem(storage, 'prefs')).toBe('mine');
    expect(readAccountLocalItem(storage, 'prefs', 'account-b')).toBe('guest');
    values.delete('prefs');
    expect(readAccountLocalItem(storage, 'prefs', 'account-b')).toBeNull();
    expect(readAccountLocalItem(storage, 'prefs', null)).toBeNull();
  });

  it('treats missing or throwing storage as empty', () => {
    expect(readAccountLocalItem(null, 'prefs')).toBeNull();
    expect(readAccountLocalItem(undefined, 'prefs')).toBeNull();
    const throwing = {
      getItem: () => {
        throw new Error('SecurityError');
      },
    };
    expect(readAccountLocalItem(throwing, 'prefs', 'account-a')).toBeNull();
  });

  it('skips network calls when the viewer is signed out or a guest', async () => {
    const fetchSpy = vi.spyOn(globalThis, 'fetch');
    expect(await readAccountCloudValue('erp-prefs', 'prefs')).toBeNull();
    expect(await writeAccountCloudValue('erp-prefs', 'prefs', { density: 'compact' })).toBe(false);

    publishAccountSession({ id: 'guest-1', anonymous: true });
    expect(await readAccountCloudValue('erp-prefs', 'prefs')).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('treats an unsaved preference as an empty optional read', async () => {
    publishAccountSession({ id: 'account-a', anonymous: false });
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(JSON.stringify({ value: null }), { status: 200 }));

    expect(await readAccountCloudValue('erp-prefs', 'preferences.v1')).toBeNull();
    expect(fetchSpy).toHaveBeenCalledWith(
      expect.stringContaining('/api/extension-storage/erp-prefs/preferences.v1?optional=true'),
      expect.objectContaining({ method: 'GET', credentials: 'include' }),
    );
  });

  it('reads, writes, and deletes values in PostgreSQL for signed-in accounts', async () => {
    publishAccountSession({ id: '11111111-1111-1111-1111-111111111111', anonymous: false });
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ value: { density: 'comfortable' } }), { status: 200 }),
      )
      .mockResolvedValueOnce(new Response(null, { status: 204 }))
      .mockResolvedValueOnce(new Response(null, { status: 204 }));

    const read = await readAccountCloudValue<{ density: string }>('erp-prefs', 'preferences.v1');
    expect(read).toEqual({ density: 'comfortable' });

    const written = await writeAccountCloudValue('erp-prefs', 'preferences.v1', {
      density: 'compact',
    });
    expect(written).toBe(true);

    const deleted = await deleteAccountCloudValue('erp-prefs', 'preferences.v1');
    expect(deleted).toBe(true);
    expect(fetchSpy).toHaveBeenCalledTimes(3);
  });

  it('hydrates once per session epoch and coalesces debounced writes', async () => {
    setAccountCloudSyncTestMode(true);
    publishAccountSession({ id: '22222222-2222-2222-2222-222222222222', anonymous: false });

    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(
        new Response(JSON.stringify({ value: ['scene-1', 'scene-2'] }), { status: 200 }),
      )
      .mockResolvedValueOnce(new Response(null, { status: 204 }));

    const applied: Array<{ remote: string[]; accountId: string }> = [];
    const unsubscribe = hydrateFromAccountCloud<string[]>({
      extensionId: 'erp-palaces',
      key: 'progress.world-1',
      applyRemote: (remote, accountId) => applied.push({ remote, accountId }),
    });

    await flushAccountCloudHydrationsForTests();
    expect(applied).toEqual([
      { remote: ['scene-1', 'scene-2'], accountId: '22222222-2222-2222-2222-222222222222' },
    ]);

    scheduleAccountCloudWrite('erp-palaces', 'progress.world-1', ['scene-1'], 200);
    scheduleAccountCloudWrite(
      'erp-palaces',
      'progress.world-1',
      ['scene-1', 'scene-2', 'scene-3'],
      200,
    );
    await vi.advanceTimersByTimeAsync(250);

    expect(fetchSpy).toHaveBeenCalledTimes(2);
    const secondCall = fetchSpy.mock.calls[1];
    expect(secondCall?.[1]?.method).toBe('PUT');
    expect(secondCall?.[1]?.body).toBe(
      JSON.stringify({ value: ['scene-1', 'scene-2', 'scene-3'] }),
    );
    unsubscribe();
  });

  it('retries a failed hydration instead of counting it as nothing stored', async () => {
    setAccountCloudSyncTestMode(true);
    publishAccountSession({ id: '33333333-3333-3333-3333-333333333333', anonymous: false });
    let resolveBody!: (payload: { value: string[] }) => void;
    const body = new Promise<{ value: string[] }>((resolve) => {
      resolveBody = resolve;
    });
    const response = new Response(null, { status: 200 });
    const readBody = vi.spyOn(response, 'json').mockReturnValue(body);
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce(response);

    const applied: string[][] = [];
    const unsubscribe = hydrateFromAccountCloud<string[]>({
      extensionId: 'erp-palaces',
      key: 'progress.world-2',
      applyRemote: (remote) => applied.push(remote),
    });

    await flushAccountCloudHydrationsForTests();
    expect(applied).toEqual([]);
    await vi.advanceTimersByTimeAsync(2_000);
    await flushAccountCloudHydrationsForTests();
    expect(applied).toEqual([]);
    await vi.advanceTimersByTimeAsync(8_000);
    expect(readBody).toHaveBeenCalledOnce();
    resolveBody({ value: ['scene-9'] });
    // Enter the drain after the transport settles but before its subscribers run.
    await Promise.resolve();
    await Promise.resolve();
    await flushAccountCloudHydrationsForTests();
    expect(applied).toEqual([['scene-9']]);

    await vi.advanceTimersByTimeAsync(120_000);
    expect(fetchSpy).toHaveBeenCalledTimes(3);
    unsubscribe();
  });

  it('stops retrying a failed hydration when unsubscribed or refused outright', async () => {
    setAccountCloudSyncTestMode(true);
    publishAccountSession({ id: '44444444-4444-4444-4444-444444444444', anonymous: false });
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce(new Response(null, { status: 503 }))
      .mockResolvedValueOnce(new Response(null, { status: 403 }));

    const unsubscribe = hydrateFromAccountCloud<string[]>({
      extensionId: 'erp-palaces',
      key: 'progress.world-3',
      applyRemote: () => undefined,
    });
    await flushAccountCloudHydrationsForTests();
    unsubscribe();
    await vi.advanceTimersByTimeAsync(120_000);
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    const again = hydrateFromAccountCloud<string[]>({
      extensionId: 'erp-palaces',
      key: 'progress.world-4',
      applyRemote: () => undefined,
    });
    await flushAccountCloudHydrationsForTests();
    await vi.advanceTimersByTimeAsync(120_000);
    expect(fetchSpy).toHaveBeenCalledTimes(2);
    again();
  });

  it('stores a value over the wire cap in parts and reads it back whole', async () => {
    publishAccountSession({ id: 'account-big', anonymous: false });
    const server = fakeExtStorage();
    const big = bigValue(900);
    expect(JSON.stringify(big).length).toBeGreaterThan(60 * 1024);

    expect(await writeAccountCloudValue('erp-big', 'project.p1', big)).toBe(true);

    expect(server.parts('project.p1').length).toBeGreaterThan(2);
    expect(server.manifest('project.p1')).toMatchObject({
      lbCloudChunks: server.parts('project.p1').length,
    });
    expect(await readAccountCloudValue('erp-big', 'project.p1')).toEqual(big);
    expect(await listAccountCloudKeys('erp-big')).toEqual(['project.p1']);
  });

  it('reads a key it has not seen once, then sends a small value as one request', async () => {
    publishAccountSession({ id: 'account-big', anonymous: false });
    const server = fakeExtStorage();

    expect(await writeAccountCloudValue('erp-big', 'prefs', { density: 'compact' })).toBe(true);
    expect(server.rows.get('prefs')).toBe('{"density":"compact"}');
    expect(await writeAccountCloudValue('erp-big', 'prefs', { density: 'cosy' })).toBe(true);
    expect(await deleteAccountCloudValue('erp-big', 'prefs')).toBe(true);

    expect(server.requests).toEqual(['GET prefs', 'PUT prefs', 'PUT prefs', 'DELETE prefs']);
  });

  it('clears the parts a value no longer needs when it shrinks or is deleted', async () => {
    publishAccountSession({ id: 'account-big', anonymous: false });
    const server = fakeExtStorage();
    await writeAccountCloudValue('erp-big', 'project.p1', bigValue(900));
    const before = server.parts('project.p1').length;

    expect(await writeAccountCloudValue('erp-big', 'project.p1', bigValue(450))).toBe(true);
    expect(server.parts('project.p1').length).toBeLessThan(before);
    expect(server.parts('project.p1')).toHaveLength(server.manifest('project.p1')!.lbCloudChunks);
    expect(await readAccountCloudValue('erp-big', 'project.p1')).toEqual(bigValue(450));

    expect(await writeAccountCloudValue('erp-big', 'project.p1', { id: 'doc' })).toBe(true);
    expect([...server.rows]).toEqual([['project.p1', '{"id":"doc"}']]);

    await writeAccountCloudValue('erp-big', 'project.p1', bigValue(900));
    expect(await deleteAccountCloudValue('erp-big', 'project.p1')).toBe(true);
    expect(server.rows.size).toBe(0);
  });

  it('clears the parts of a value another browser wrote', async () => {
    publishAccountSession({ id: 'account-big', anonymous: false });
    const server = fakeExtStorage();
    const elsewhere = async (key: string) => {
      await writeAccountCloudValue('erp-big', key, bigValue(1800));
      resetAccountCloudStorageForTests();
    };

    await elsewhere('shrunk');
    expect(await writeAccountCloudValue('erp-big', 'shrunk', bigValue(900))).toBe(true);
    expect(server.parts('shrunk')).toHaveLength(server.manifest('shrunk')!.lbCloudChunks);
    expect(await readAccountCloudValue('erp-big', 'shrunk')).toEqual(bigValue(900));

    await elsewhere('replaced');
    expect(await writeAccountCloudValue('erp-big', 'replaced', { small: true })).toBe(true);
    expect(server.parts('replaced')).toEqual([]);

    await elsewhere('deleted');
    expect(await deleteAccountCloudValue('erp-big', 'deleted')).toBe(true);
    expect(server.parts('deleted')).toEqual([]);
    expect(server.rows.has('deleted')).toBe(false);
  });

  it('reports a value that could not be stored and leaves none of it behind', async () => {
    publishAccountSession({ id: 'account-big', anonymous: false });
    const server = fakeExtStorage((key, method) =>
      method === 'PUT' && key === 'project.p1:chunk:1' ? 409 : undefined,
    );

    expect(await writeAccountCloudValue('erp-big', 'project.huge', bigValue(9_000))).toBe(false);
    expect(server.requests).toEqual([]);

    expect(await writeAccountCloudValue('erp-big', 'project.p1', bigValue(900))).toBe(false);
    expect(server.rows.size).toBe(0);
  });

  it('keeps the stored value whole when a rewrite fails', async () => {
    publishAccountSession({ id: 'account-big', anonymous: false });
    let failing: Refusal;
    const server = fakeExtStorage((key, method) =>
      method === 'PUT' && /:chunk:\d+$/.test(key) ? failing : undefined,
    );
    const first = bigValue(900);
    const second = bigValue(901);
    await writeAccountCloudValue('erp-big', 'project.p1', first);
    const stored = [...server.rows];

    for (failing of [409, 429, 'down'] as const) {
      expect(await writeAccountCloudValue('erp-big', 'project.p1', second)).toBe(false);
      expect([...server.rows]).toEqual(stored);
      expect(await readAccountCloudValue('erp-big', 'project.p1')).toEqual(first);
    }

    failing = undefined;
    expect(await writeAccountCloudValue('erp-big', 'project.p1', second)).toBe(true);
    expect(server.parts('project.p1')).toHaveLength(server.manifest('project.p1')!.lbCloudChunks);
    expect(await readAccountCloudValue('erp-big', 'project.p1')).toEqual(second);
  });

  it('settles a rewrite whose last answer never came back', async () => {
    publishAccountSession({ id: 'account-big', anonymous: false });
    let next: Refusal;
    const server = fakeExtStorage((key, method) => {
      if (method !== 'PUT' || key !== 'project.p1') return undefined;
      const refusal = next;
      next = undefined;
      return refusal;
    });
    await writeAccountCloudValue('erp-big', 'project.p1', bigValue(900));

    next = 'lost';
    expect(await writeAccountCloudValue('erp-big', 'project.p1', bigValue(901))).toBe(true);
    expect(await readAccountCloudValue('erp-big', 'project.p1')).toEqual(bigValue(901));

    next = 'down';
    expect(await writeAccountCloudValue('erp-big', 'project.p1', bigValue(902))).toBe(false);
    expect(await readAccountCloudValue('erp-big', 'project.p1')).toEqual(bigValue(901));
    expect(server.parts('project.p1')).toHaveLength(server.manifest('project.p1')!.lbCloudChunks);
  });

  it('reads a value stored before parts had a second place, and rewrites beside it', async () => {
    publishAccountSession({ id: 'account-big', anonymous: false });
    const server = fakeExtStorage();
    const text = JSON.stringify({ id: 'doc', notes: ['one', 'two'] });
    server.rows.set('project.p1', '{"lbCloudChunks":2,"id":"mp1x2abc0123abcd"}');
    server.rows.set(
      'project.p1:chunk:0',
      JSON.stringify({ id: 'mp1x2abc0123abcd', data: text.slice(0, 9) }),
    );
    server.rows.set(
      'project.p1:chunk:1',
      JSON.stringify({ id: 'mp1x2abc0123abcd', data: text.slice(9) }),
    );

    expect(await readAccountCloudValue('erp-big', 'project.p1')).toEqual(JSON.parse(text));

    expect(await writeAccountCloudValue('erp-big', 'project.p1', bigValue(900))).toBe(true);
    expect(server.manifest('project.p1')).toMatchObject({ from: 16 });
    expect(server.parts('project.p1')).not.toContain('project.p1:chunk:0');
    expect(await readAccountCloudValue('erp-big', 'project.p1')).toEqual(bigValue(900));
  });

  it('frees the parts nothing names when the account is full', async () => {
    publishAccountSession({ id: 'account-big', anonymous: false });
    const server = fakeExtStorage((_key, method) =>
      method === 'PUT' && server.rows.has('gone:chunk:0') ? 409 : undefined,
    );
    const underWay = `${Date.now().toString(36)}-recent`;
    for (const [key, value] of [
      ['gone:chunk:0', '{"id":"old","data":"x"}'],
      ['gone:chunk:1', '{"id":"old","data":"y"}'],
      ['kept', '{"lbCloudChunks":1,"id":"live"}'],
      ['kept:chunk:0', '{"id":"live","data":"1"}'],
      ['kept:chunk:5', '{"id":"old","data":"2"}'],
      ['plain', '"whole"'],
      ['plain:chunk:0', '{"id":"old","data":"3"}'],
      ['coming:chunk:0', JSON.stringify({ id: underWay, data: '4' })],
      ['page:chunk:3', '{"mine":1}'],
    ] as const) {
      server.rows.set(key, value);
    }

    expect(await writeAccountCloudValue('erp-big', 'project.p1', bigValue(900))).toBe(true);

    expect(server.parts('gone')).toEqual([]);
    expect(server.parts('kept')).toEqual(['kept:chunk:0']);
    expect(server.parts('plain')).toEqual([]);
    expect(server.parts('coming')).toEqual(['coming:chunk:0']);
    expect(server.rows.get('page:chunk:3')).toBe('{"mine":1}');
    expect(await readAccountCloudValue('erp-big', 'kept')).toBe(1);
    expect(await readAccountCloudValue('erp-big', 'project.p1')).toEqual(bigValue(900));
  });

  it('frees them for a value sent as one request too', async () => {
    publishAccountSession({ id: 'account-big', anonymous: false });
    const server = fakeExtStorage((_key, method) =>
      method === 'PUT' && server.rows.has('gone:chunk:0') ? 409 : undefined,
    );
    server.rows.set('gone:chunk:0', '{"id":"old","data":"x"}');

    expect(await writeAccountCloudValue('erp-big', 'prefs', { density: 'compact' })).toBe(true);

    expect([...server.rows]).toEqual([['prefs', '{"density":"compact"}']]);
  });

  it('leaves the parts of a write that is still under way', async () => {
    publishAccountSession({ id: 'account-big', anonymous: false });
    let finishFirst!: () => void;
    const held = new Promise<void>((resolve) => {
      finishFirst = resolve;
    });
    const server = fakeExtStorage(async (key, method) => {
      if (method !== 'PUT') return undefined;
      if (key === 'first') await held;
      return key.startsWith('second:chunk:') ? 409 : undefined;
    });

    const first = writeAccountCloudValue('erp-big', 'first', bigValue(900));
    expect(await writeAccountCloudValue('erp-big', 'second', bigValue(901))).toBe(false);
    expect(server.requests).toContain('LIST');
    finishFirst();

    expect(await first).toBe(true);
    expect(await readAccountCloudValue('erp-big', 'first')).toEqual(bigValue(900));
  });

  it('does not join parts of two different writes', async () => {
    setAccountCloudSyncTestMode(true);
    publishAccountSession({ id: 'account-big', anonymous: false });
    const server = fakeExtStorage();
    await writeAccountCloudValue('erp-big', 'project.p1', bigValue(900));
    const part = JSON.parse(server.rows.get('project.p1:chunk:1')!) as { data: string };
    server.rows.set('project.p1:chunk:1', JSON.stringify({ id: 'another-write', data: part.data }));

    expect(await readAccountCloudValue('erp-big', 'project.p1')).toBeNull();
    const applyRemote = vi.fn();
    const unsubscribe = hydrateFromAccountCloud({
      extensionId: 'erp-big',
      key: 'project.p1',
      applyRemote,
    });
    await flushAccountCloudHydrationsForTests();
    expect(applyRemote).not.toHaveBeenCalled();
    unsubscribe();
  });

  it('finishes one write of a key before it starts the next', async () => {
    publishAccountSession({ id: 'account-big', anonymous: false });
    const server = fakeExtStorage();

    const writes = [
      writeAccountCloudValue('erp-big', 'project.p1', bigValue(900)),
      writeAccountCloudValue('erp-big', 'project.p1', bigValue(450)),
      writeAccountCloudValue('erp-big', 'project.p1', { id: 'doc' }),
      writeAccountCloudValue('erp-big', 'project.p1', bigValue(600)),
    ];
    expect(await Promise.all(writes)).toEqual([true, true, true, true]);

    const sent = server.requests.filter((request) => request.startsWith('PUT '));
    const partsBeforeEachHead = sent
      .join('\n')
      .split('PUT project.p1\n')
      .map((run) => run.match(/chunk:\d+/g) ?? []);
    expect(
      partsBeforeEachHead.map((run) => new Set(run.map((part) => Number(part.slice(6)) >= 16))),
    ).toEqual([new Set([false]), new Set([true]), new Set(), new Set([false])]);
    expect(await readAccountCloudValue('erp-big', 'project.p1')).toEqual(bigValue(600));
    expect(await deleteAccountCloudValue('erp-big', 'project.p1')).toBe(true);
    expect(server.rows.size).toBe(0);
  });

  it('holds a later write until a small one before it is done', async () => {
    publishAccountSession({ id: 'account-big', anonymous: false });
    let finishSmall!: () => void;
    const held = new Promise<void>((resolve) => {
      finishSmall = resolve;
    });
    let smallSent = false;
    fakeExtStorage(async (key, method) => {
      if (method !== 'PUT' || key !== 'project.p1' || smallSent) return undefined;
      smallSent = true;
      await held;
      return undefined;
    });

    const small = writeAccountCloudValue('erp-big', 'project.p1', { id: 'doc' });
    const big = writeAccountCloudValue('erp-big', 'project.p1', bigValue(900));
    await vi.advanceTimersByTimeAsync(10);
    finishSmall();

    expect(await Promise.all([small, big])).toEqual([true, true]);
    expect(await readAccountCloudValue('erp-big', 'project.p1')).toEqual(bigValue(900));
  });

  it('splits a value whose bytes pass the cap though its length does not', async () => {
    publishAccountSession({ id: 'account-big', anonymous: false });
    const server = fakeExtStorage();
    const arabic = { text: 'س'.repeat(20_000) };
    expect(JSON.stringify({ value: arabic }).length).toBeLessThan(30 * 1024);

    expect(await writeAccountCloudValue('erp-big', 'note', arabic)).toBe(true);

    expect(server.parts('note').length).toBeGreaterThan(1);
    expect(await readAccountCloudValue('erp-big', 'note')).toEqual(arabic);
  });

  it('refuses keys it could mistake for parts and keys too long to split', async () => {
    publishAccountSession({ id: 'account-big', anonymous: false });
    const server = fakeExtStorage();
    const long = (end: string) => `${'p'.repeat(127)}${end}`;

    expect(await writeAccountCloudValue('erp-big', 'page:chunk:3', { mine: 1 })).toBe(false);
    expect(await writeAccountCloudValue('erp-big', long('a'), bigValue(900))).toBe(false);
    expect(server.requests).toEqual([]);

    expect(await writeAccountCloudValue('erp-big', long('a'), { small: 1 })).toBe(true);
    expect(await writeAccountCloudValue('erp-big', long('b'), { small: 2 })).toBe(true);
    expect(await readAccountCloudValue('erp-big', long('a'))).toEqual({ small: 1 });
  });

  it('gives back a value that is shaped like its own manifest', async () => {
    publishAccountSession({ id: 'account-big', anonymous: false });
    fakeExtStorage();
    const value = { lbCloudChunks: 2, id: 'abc' };

    expect(await writeAccountCloudValue('erp-big', 'lookalike', value)).toBe(true);

    expect(await readAccountCloudValue('erp-big', 'lookalike')).toEqual(value);
  });

  it('tells a scheduled write whether it was stored', async () => {
    setAccountCloudSyncTestMode(true);
    publishAccountSession({ id: 'account-big', anonymous: false });
    fakeExtStorage((key, method) => (method === 'PUT' && key === 'refused' ? 409 : undefined));
    const settled = vi.fn();

    scheduleAccountCloudWrite('erp-big', 'prefs', { density: 'compact' }, 200, settled);
    scheduleAccountCloudWrite('erp-big', 'refused', { density: 'compact' }, 200, settled);
    scheduleAccountCloudWrite('erp-big', 'huge', bigValue(9_000), 200, settled);
    await vi.advanceTimersByTimeAsync(250);

    expect(settled.mock.calls).toEqual(
      expect.arrayContaining([
        [true, 'stored'],
        [false, 'full'],
        [false, 'too-large'],
      ]),
    );
    expect(settled).toHaveBeenCalledTimes(3);
  });

  it('drops a scheduled write of a key that is deleted first', async () => {
    setAccountCloudSyncTestMode(true);
    publishAccountSession({ id: 'account-big', anonymous: false });
    const server = fakeExtStorage();
    const settled = vi.fn();

    scheduleAccountCloudWrite('erp-big', 'project.p1', { id: 'doc' }, 200, settled);
    expect(await deleteAccountCloudValue('erp-big', 'project.p1')).toBe(true);
    await vi.advanceTimersByTimeAsync(250);

    expect(server.requests).not.toContain('PUT project.p1');
    expect(settled).not.toHaveBeenCalled();
  });

  it.each([200, 503])(
    'ignores a late hydration response with status %i after unsubscribe',
    async (status) => {
      setAccountCloudSyncTestMode(true);
      const accountId = '55555555-5555-5555-5555-555555555555';
      publishAccountSession({ id: accountId, anonymous: false });
      let finishFetch!: (response: Response) => void;
      const pendingResponse = new Promise<Response>((resolve) => {
        finishFetch = resolve;
      });
      const fetchSpy = vi
        .spyOn(globalThis, 'fetch')
        .mockReturnValueOnce(pendingResponse)
        .mockResolvedValue(new Response(JSON.stringify({ value: ['current'] })));
      const options = {
        extensionId: 'erp-palaces',
        key: 'progress.world-5',
        applyRemote: vi.fn<(remote: string[], accountId: string) => void>(),
      };

      const unsubscribe = hydrateFromAccountCloud(options);
      unsubscribe();
      finishFetch(new Response(JSON.stringify({ value: ['late'] }), { status }));
      await flushAccountCloudHydrationsForTests();
      await vi.advanceTimersByTimeAsync(120_000);
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(options.applyRemote).not.toHaveBeenCalled();

      const unsubscribeAgain = hydrateFromAccountCloud(options);
      await flushAccountCloudHydrationsForTests();
      expect(fetchSpy).toHaveBeenCalledTimes(2);
      expect(options.applyRemote).toHaveBeenCalledExactlyOnceWith(['current'], accountId);
      unsubscribeAgain();
    },
  );

  it.each([401, 403])(
    'does not mark epoch hydrated when hydration receives HTTP %i',
    async (status) => {
      setAccountCloudSyncTestMode(true);
      const accountId = '66666666-6666-6666-6666-666666666666';
      publishAccountSession({ id: accountId, anonymous: false });
      const fetchSpy = vi
        .spyOn(globalThis, 'fetch')
        .mockResolvedValueOnce(new Response(null, { status }))
        .mockResolvedValueOnce(
          new Response(JSON.stringify({ value: ['recovered'] }), { status: 200 }),
        );
      const applied: string[][] = [];

      const unsub1 = hydrateFromAccountCloud<string[]>({
        extensionId: 'erp-palaces',
        key: 'progress.auth-recovery',
        applyRemote: (remote) => applied.push(remote),
      });
      await flushAccountCloudHydrationsForTests();
      await vi.advanceTimersByTimeAsync(120_000);
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(applied).toEqual([]);
      unsub1();

      // Re-mounting / re-subscribing in the same epoch after auth recovery must retry.
      const unsub2 = hydrateFromAccountCloud<string[]>({
        extensionId: 'erp-palaces',
        key: 'progress.auth-recovery',
        applyRemote: (remote) => applied.push(remote),
      });
      await flushAccountCloudHydrationsForTests();
      expect(fetchSpy).toHaveBeenCalledTimes(2);
      expect(applied).toEqual([['recovered']]);
      unsub2();
    },
  );

  it('clears pending debounced writes on account switch', async () => {
    setAccountCloudSyncTestMode(true);
    publishAccountSession({ id: 'account-switch-a', anonymous: false });
    const fetchSpy = vi
      .spyOn(globalThis, 'fetch')
      .mockResolvedValue(new Response(null, { status: 204 }));
    const settled = vi.fn();

    scheduleAccountCloudWrite('erp-prefs', 'theme', { mode: 'dark' }, 200, settled);
    publishAccountSession({ id: 'account-switch-b', anonymous: false });
    await vi.advanceTimersByTimeAsync(300);

    expect(fetchSpy).not.toHaveBeenCalled();
    expect(settled).not.toHaveBeenCalled();
  });
});
