import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';

const { mockFetchResult, mockAudience } = vi.hoisted(() => ({
  mockFetchResult: vi.fn(),
  mockAudience: vi.fn(() => 'account-a'),
}));

vi.mock('./platformClient', () => ({
  platformFetchResult: mockFetchResult,
  getPlatformFetchAudienceKey: mockAudience,
}));

import {
  getUserSettings,
  invalidateUserSettingsCache,
  mergeSettingsNamespace,
  mergeUserSettings,
  putUserSettingsOnPageHide,
} from './userSettingsApi';

describe('getUserSettings', () => {
  let runtime = createTestRuntime();
  beforeEach(() => {
    vi.clearAllMocks();
    runtime = createTestRuntime();
    invalidateUserSettingsCache(runtime);
  });

  it('collapses concurrent and back-to-back callers within TTL, then fetches fresh after expiry or write', async () => {
    vi.useFakeTimers();
    try {
      mockFetchResult
        .mockResolvedValueOnce({ ok: true, status: 200, data: { theme: 'dark' } })
        .mockResolvedValueOnce({ ok: true, status: 200, data: { theme: 'light' } });

      const [first, second] = await Promise.all([
        getUserSettings(runtime),
        getUserSettings(runtime),
      ]);
      expect(mockFetchResult).toHaveBeenCalledTimes(1);
      expect(first).toBe(second);

      const immediate = await getUserSettings(runtime);
      expect(mockFetchResult).toHaveBeenCalledTimes(1);
      expect(immediate).toEqual({ ok: true, status: 200, data: { theme: 'dark' } });

      vi.advanceTimersByTime(5_001);
      const third = await getUserSettings(runtime);
      expect(mockFetchResult).toHaveBeenCalledTimes(2);
      expect(third).toEqual({ ok: true, status: 200, data: { theme: 'light' } });
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('mergeUserSettings', () => {
  let runtime = createTestRuntime();
  beforeEach(() => {
    vi.clearAllMocks();
    runtime = createTestRuntime();
    invalidateUserSettingsCache(runtime);
  });

  it('sends only the patch and returns the server-merged settings', async () => {
    mockFetchResult.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: {
        theme: 'dark',
        jobs: { savedSearches: [{ id: 's1' }] },
        programmingLanguage: 'python',
      },
    });

    const settings = await mergeUserSettings(
      { programmingLanguage: 'python' },
      () => true,
      undefined,
      runtime,
    );

    expect(mockFetchResult).toHaveBeenCalledTimes(1);
    const [path, init] = mockFetchResult.mock.calls[0]!;
    expect(path).toBe('/api/profiles/me/settings');
    expect(init.method).toBe('PUT');
    expect(JSON.parse(init.body)).toEqual({ programmingLanguage: 'python' });
    expect(settings).toEqual({
      theme: 'dark',
      jobs: { savedSearches: [{ id: 's1' }] },
      programmingLanguage: 'python',
    });
  });

  it('rejects when the server refuses the write', async () => {
    mockFetchResult.mockResolvedValueOnce({ ok: false, status: 500, error: 'boom' });

    await expect(
      mergeUserSettings({ theme: 'dark' }, () => true, undefined, runtime),
    ).rejects.toThrow(/boom/);

    expect(mockFetchResult).toHaveBeenCalledTimes(1);
  });

  it('sends expected revisions and reports a conflict with its status', async () => {
    mockFetchResult.mockResolvedValueOnce({ ok: false, status: 409, error: 'settings changed' });

    const write = mergeUserSettings(
      { memoryAlphabetRoom: { title: 'B' } },
      () => true,
      { memoryAlphabetRoom: 2 },
      runtime,
    );

    await expect(write).rejects.toMatchObject({ status: 409 });
    expect(JSON.parse(mockFetchResult.mock.calls[0]![1].body)).toEqual({
      memoryAlphabetRoom: { title: 'B' },
      expectedRevisions: { memoryAlphabetRoom: 2 },
    });
  });

  it('sends a page-hide save as one keepalive PUT, ahead of a queued read-modify-write', async () => {
    mockFetchResult
      .mockResolvedValueOnce({ ok: true, status: 200, data: {} })
      .mockResolvedValueOnce({ ok: false, status: 503 });
    // A read-modify-write is waiting its turn when the page hides.
    const queued = mergeSettingsNamespace('roomsStudio', () => ({ version: 1 }), runtime);

    const leaving = putUserSettingsOnPageHide(
      { roomsStudio: { version: 1 } },
      { roomsStudio: 3 },
      runtime,
    );
    expect(mockFetchResult).toHaveBeenCalledTimes(1);
    const [path, init] = mockFetchResult.mock.calls[0]!;
    expect(path).toBe('/api/profiles/me/settings');
    expect(init).toMatchObject({ method: 'PUT', keepalive: true });
    expect(JSON.parse(init.body)).toEqual({
      roomsStudio: { version: 1 },
      expectedRevisions: { roomsStudio: 3 },
    });
    await expect(leaving).resolves.toMatchObject({ ok: true });
    await expect(queued).resolves.toBeNull();
  });

  it('keeps later writes flowing after a rejected one', async () => {
    mockFetchResult
      .mockResolvedValueOnce({ ok: false, status: 500, error: 'boom' })
      .mockResolvedValueOnce({ ok: true, status: 200, data: { theme: 'light' } });

    const failed = mergeUserSettings({ theme: 'dark' }, () => true, undefined, runtime);
    const next = mergeUserSettings({ theme: 'light' }, () => true, undefined, runtime);

    await expect(failed).rejects.toThrow(/boom/);
    expect(await next).toEqual({ theme: 'light' });
    expect(JSON.parse(mockFetchResult.mock.calls[1]![1].body)).toEqual({ theme: 'light' });
  });
});

describe('settings account boundaries', () => {
  let runtime = createTestRuntime();
  beforeEach(() => {
    vi.clearAllMocks();
    runtime = createTestRuntime();
    invalidateUserSettingsCache(runtime);
    mockAudience.mockReturnValue('account-a');
  });

  it('does not reuse a pending settings read for another account', async () => {
    let resolveFirst!: (value: unknown) => void;
    const firstRequest = new Promise((resolve) => {
      resolveFirst = resolve;
    });
    mockFetchResult
      .mockReturnValueOnce(firstRequest)
      .mockResolvedValueOnce({ ok: true, data: { theme: 'light' } });
    const first = getUserSettings(runtime);
    mockAudience.mockReturnValue('account-b');
    const second = getUserSettings(runtime);
    expect(mockFetchResult).toHaveBeenCalledTimes(2);
    expect((await second).ok).toBe(true);
    resolveFirst({ ok: true, data: { theme: 'dark' } });
    await first;
  });

  it('cancels queued patches after the authenticated account changes', async () => {
    const pending = mergeUserSettings(
      { memoryAlphabet: { version: 1, choices: {} } },
      () => true,
      undefined,
      runtime,
    );
    mockAudience.mockReturnValue('account-b');
    expect(await pending).toBeNull();
    expect(mockFetchResult).not.toHaveBeenCalled();
  });

  it('checks the initiating session when its queued turn arrives', async () => {
    let active = true;
    let release!: (value: unknown) => void;
    mockFetchResult.mockReturnValueOnce(
      new Promise((resolve) => {
        release = resolve;
      }),
    );
    const first = mergeUserSettings({ theme: 'dark' }, () => true, undefined, runtime);
    const second = mergeUserSettings({ memoryAlphabet: {} }, () => active, undefined, runtime);
    active = false;
    release({ ok: true, data: { theme: 'dark' } });
    await first;
    expect(await second).toBeNull();
    expect(mockFetchResult).toHaveBeenCalledTimes(1);
  });

  it('never resends an alphabet another client may have updated', async () => {
    const currentAlphabet = { version: 1, choices: { b: 'b-ball' }, hooks: {} };
    mockFetchResult.mockImplementationOnce(async (_path, init) => ({
      ok: true,
      data: { memoryAlphabet: currentAlphabet, theme: 'dark', ...JSON.parse(init.body) },
    }));

    const settings = await mergeUserSettings({ theme: 'light' });

    expect(JSON.parse(mockFetchResult.mock.calls[0]![1].body)).toEqual({ theme: 'light' });
    expect(settings).toEqual({ memoryAlphabet: currentAlphabet, theme: 'light' });
  });

  it('saves an alphabet when unrelated stored settings exceed the request limit', async () => {
    const existing = { jobs: { savedSearches: [{ query: 'x'.repeat(70_000) }] }, theme: 'dark' };
    const memoryAlphabet = { version: 1, choices: { a: 'a-anchor' }, hooks: {} };
    expect(JSON.stringify(existing).length).toBeGreaterThan(64 * 1024);
    mockFetchResult.mockImplementationOnce(async (_path, init) => {
      if (init.body.length > 64 * 1024) {
        return { ok: false, status: 400, error: 'invalid json' };
      }
      return { ok: true, data: { ...existing, ...JSON.parse(init.body) } };
    });

    const settings = await mergeUserSettings({ memoryAlphabet });

    expect(JSON.parse(mockFetchResult.mock.calls[0]![1].body)).toEqual({ memoryAlphabet });
    expect(settings).toEqual({ ...existing, memoryAlphabet });
  });

  it('preserves the separate story library and room when an old client saves a v1 alphabet', async () => {
    const oldAlphabet = { version: 1, choices: { a: 'a-anchor' }, hooks: {} };
    const memoryAlphabetStories = { version: 1, stories: [{ id: 'new-client-story' }] };
    const memoryAlphabetRoom = { version: 1, title: 'My kitchen', items: [{ id: 'room-one' }] };
    mockFetchResult.mockImplementationOnce(async (_path, init) => ({
      ok: true,
      data: { memoryAlphabetStories, memoryAlphabetRoom, ...JSON.parse(init.body) },
    }));

    const saved = await mergeUserSettings({ memoryAlphabet: oldAlphabet });

    expect(JSON.parse(mockFetchResult.mock.calls[0]![1].body)).toEqual({
      memoryAlphabet: oldAlphabet,
    });
    expect(saved?.memoryAlphabetStories).toEqual(memoryAlphabetStories);
    expect(saved?.memoryAlphabetRoom).toEqual(memoryAlphabetRoom);
  });

  it('sends alphabet, story, and room namespaces together in one explicit patch', async () => {
    const patch = {
      memoryAlphabet: { version: 1, choices: { n0: 'n0-ring' }, hooks: {} },
      memoryAlphabetStories: { version: 1, stories: [{ id: 'story-one' }] },
      memoryAlphabetRoom: { version: 1, title: 'My kitchen', items: [{ id: 'room-one' }] },
    };
    mockFetchResult.mockImplementationOnce(async (_path, init) => ({
      ok: true,
      data: { theme: 'dark', ...JSON.parse(init.body) },
    }));

    const saved = await mergeUserSettings(patch);

    expect(mockFetchResult).toHaveBeenCalledTimes(1);
    expect(JSON.parse(mockFetchResult.mock.calls[0]![1].body)).toEqual(patch);
    expect(saved).toEqual({ theme: 'dark', ...patch });
  });
});

describe('mergeSettingsNamespace', () => {
  let runtime = createTestRuntime();
  beforeEach(() => {
    vi.clearAllMocks();
    runtime = createTestRuntime();
    invalidateUserSettingsCache(runtime);
    mockAudience.mockReturnValue('account-a');
  });

  it('reads the namespace fresh and writes only that key', async () => {
    mockFetchResult
      .mockResolvedValueOnce({ ok: true, data: { theme: 'dark', jobs: { savedSearches: [1] } } })
      .mockImplementationOnce(async (_path, init) => ({
        ok: true,
        data: { theme: 'dark', ...JSON.parse(init.body) },
      }));

    const saved = await mergeSettingsNamespace(
      'jobs',
      (current) => ({
        ...(current as object),
        savedSearches: [1, 2],
      }),
      runtime,
    );

    expect(mockFetchResult).toHaveBeenCalledTimes(2);
    expect(mockFetchResult.mock.calls[0]![1]).toEqual({ cache: 'no-store' });
    expect(JSON.parse(mockFetchResult.mock.calls[1]![1].body)).toEqual({
      jobs: { savedSearches: [1, 2] },
    });
    expect(saved).toEqual({ theme: 'dark', jobs: { savedSearches: [1, 2] } });
  });

  it('prevents an older in-flight getUserSettings GET from overwriting resolvedGets after a PUT', async () => {
    let resolveStaleGet!: (value: unknown) => void;
    mockFetchResult
      .mockReturnValueOnce(
        new Promise((resolve) => {
          resolveStaleGet = resolve;
        }),
      )
      .mockResolvedValueOnce({ ok: true, data: { theme: 'dark' } });

    const staleGet = getUserSettings(runtime);
    await mergeUserSettings({ theme: 'dark' }, () => true, undefined, runtime);
    resolveStaleGet({ ok: true, data: { theme: 'light' } });
    await staleGet;

    const current = await getUserSettings(runtime);
    expect(current).toEqual({ ok: true, data: { theme: 'dark' } });
  });

  it('sends the stored revision and re-applies the update once after a conflict', async () => {
    mockFetchResult
      .mockResolvedValueOnce({ ok: true, data: { jobs: { a: 1 }, settingsRevisions: { jobs: 3 } } })
      .mockResolvedValueOnce({ ok: false, status: 409, error: 'conflict' })
      .mockResolvedValueOnce({
        ok: true,
        data: { jobs: { a: 1, b: 2 }, settingsRevisions: { jobs: 4 } },
      })
      .mockImplementationOnce(async (_path, init) => ({ ok: true, data: JSON.parse(init.body) }));

    const saved = await mergeSettingsNamespace('jobs', (current) => ({
      ...(current as object),
      c: 3,
    }));

    expect(JSON.parse(mockFetchResult.mock.calls[1]![1].body)).toEqual({
      jobs: { a: 1, c: 3 },
      expectedRevisions: { jobs: 3 },
    });
    expect(JSON.parse(mockFetchResult.mock.calls[3]![1].body)).toEqual({
      jobs: { a: 1, b: 2, c: 3 },
      expectedRevisions: { jobs: 4 },
    });
    expect(saved).toMatchObject({ jobs: { a: 1, b: 2, c: 3 } });
  });

  it('does not write when the read fails', async () => {
    mockFetchResult.mockResolvedValueOnce({ ok: false, status: 503, error: 'down' });

    await expect(mergeSettingsNamespace('jobs', () => ({}))).resolves.toBeNull();
    expect(mockFetchResult).toHaveBeenCalledTimes(1);
  });
});
