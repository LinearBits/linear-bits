// @vitest-environment happy-dom

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { confirmPendingRecordingNavigation } from '@/lib/navigation/pendingRecordingGuard';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import {
  __resetRecordingLibraryForTests,
  __setRecordingBackendForTests,
  deleteTake,
  deleteTakesForSession,
  discardFailedTake,
  ensureFailedTakeUrl,
  ensureTakeUrl,
  getFailedRecordingTakes,
  getRecordingLibraryHasMore,
  getRecordingLibraryState,
  loadMoreRecordingTakes,
  MAX_FAILED_RECORDING_BYTES,
  MAX_FAILED_RECORDING_TAKES,
  recordingLibrarySupported,
  retryFailedTake,
  saveTake,
  setRecordingScope,
  setTakePlaybackActive,
} from './recordingLibrary';

type Backend = NonNullable<Parameters<typeof __setRecordingBackendForTests>[0]>;
type Rec = Parameters<Backend['put']>[0];

function fakeBackend(available = true): Backend & { rows: Map<string, Rec> } {
  const rows = new Map<string, Rec>();
  return {
    available,
    rows,
    async put(rec: Rec) {
      rows.set(rec.id, rec);
    },
    async listBySession(
      sessionId: string,
      {
        limit,
        before,
        identityEpoch,
      }: {
        limit: number;
        before: { createdAt: number; id: string } | null;
        identityEpoch: string;
      },
    ) {
      return [...rows.values()]
        .filter((r) => r.sessionId === sessionId && r.identityEpoch === identityEpoch)
        .sort((a, b) => b.createdAt - a.createdAt || b.id.localeCompare(a.id))
        .filter(
          (row) =>
            !before ||
            row.createdAt < before.createdAt ||
            (row.createdAt === before.createdAt && row.id < before.id),
        )
        .slice(0, limit)
        .map(({ id, sessionId, mimeType, sizeBytes, durationSec, beatOffsetSec, createdAt }) => ({
          id,
          sessionId,
          identityEpoch,
          mimeType,
          sizeBytes,
          durationSec,
          ...(beatOffsetSec != null ? { beatOffsetSec } : {}),
          createdAt,
        }));
    },
    async get(id: string) {
      return rows.get(id) ?? null;
    },
    async remove(id: string) {
      rows.delete(id);
    },
    async removeBySession(sessionId: string) {
      for (const [id, row] of rows) if (row.sessionId === sessionId) rows.delete(id);
    },
  };
}

const OWNER_A = 'account:owner-a:self';
const OWNER_B = 'account:owner-b:self';
const OWNER_C = 'account:owner-c:self';
const recordingScope = (sessionId: string, identityEpoch = OWNER_A) => ({
  sessionId,
  identityEpoch,
});

const take = (sessionId: string, createdAt: number, identityEpoch = OWNER_A) => ({
  sessionId,
  identityEpoch,
  blob: new Blob(['x'.repeat(32)], { type: 'audio/webm' }),
  mimeType: 'audio/webm',
  sizeBytes: 32,
  durationSec: 12,
  createdAt,
});

let runtime: AppRuntime;

beforeEach(() => {
  runtime = createTestRuntime();
  vi.stubGlobal(
    'URL',
    Object.assign(URL, {
      createObjectURL: vi.fn(() => 'blob:take'),
      revokeObjectURL: vi.fn(),
    }),
  );
  __setRecordingBackendForTests(fakeBackend(true), runtime);
  __resetRecordingLibraryForTests(runtime);
});

afterEach(() => {
  __resetRecordingLibraryForTests(runtime);
  __setRecordingBackendForTests(null, runtime);
  vi.useRealTimers();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('recordingLibrary', () => {
  it('reports support from the backend', () => {
    expect(recordingLibrarySupported(runtime)).toBe(true);
    __setRecordingBackendForTests(fakeBackend(false), runtime);
    expect(recordingLibrarySupported(runtime)).toBe(false);
  });

  it('saves a take into the active session and lists it newest-first', async () => {
    setRecordingScope(recordingScope('s1'), runtime);
    expect(await saveTake(take('s1', 100), runtime)).toBe(true);
    expect(await saveTake(take('s1', 300), runtime)).toBe(true);

    const list = getRecordingLibraryState(runtime);
    expect(list).toHaveLength(2);
    expect(list[0]?.createdAt).toBe(300); // newest first
    expect(list[0]?.url).toBe('');
    expect(await ensureTakeUrl(list[0]!.id, runtime)).toBe('blob:take');
    expect(getRecordingLibraryState(runtime)[0]?.url).toBe('blob:take');
    expect(list[0]?.durationSec).toBe(12);
  });

  it('persists the beat offset and reads legacy rows as offset 0', async () => {
    const backend = fakeBackend(true);
    __setRecordingBackendForTests(backend, runtime);
    setRecordingScope(recordingScope('s1'), runtime);
    expect(await saveTake({ ...take('s1', 100), beatOffsetSec: 4 }, runtime)).toBe(true);
    // A row written before the field existed.
    backend.rows.set('legacy', {
      id: 'legacy',
      sessionId: 's1',
      identityEpoch: OWNER_A,
      blob: new Blob(['x'], { type: 'audio/webm' }),
      mimeType: 'audio/webm',
      sizeBytes: 1,
      durationSec: 3,
      createdAt: 50,
    });
    setRecordingScope(null, runtime);
    setRecordingScope(recordingScope('s1'), runtime);
    await vi.waitFor(() => expect(getRecordingLibraryState(runtime)).toHaveLength(2));

    const [newest, legacy] = getRecordingLibraryState(runtime);
    expect(newest?.beatOffsetSec).toBe(4);
    expect(backend.rows.get(newest!.id)?.beatOffsetSec).toBe(4);
    expect(legacy?.beatOffsetSec).toBe(0);
  });

  it('scopes saved takes by session id', async () => {
    setRecordingScope(recordingScope('s1'), runtime);
    await saveTake(take('s1', 100), runtime);
    await saveTake(take('s2', 200), runtime); // different session, not in the active list

    expect(getRecordingLibraryState(runtime)).toHaveLength(1);

    setRecordingScope(recordingScope('s2'), runtime);
    // reload is fire-and-forget; let it settle.
    await new Promise((r) => setTimeout(r, 0));
    expect(getRecordingLibraryState(runtime).every((t) => t.sessionId === 's2')).toBe(true);
    expect(getRecordingLibraryState(runtime)).toHaveLength(1);
  });

  it('isolates durable takes when the account changes under the same session id', async () => {
    const active = fakeBackend(true);
    __setRecordingBackendForTests(active, runtime);
    setRecordingScope(recordingScope('s1'), runtime);
    await saveTake(take('s1', 100), runtime);
    const saved = getRecordingLibraryState(runtime)[0]!;
    expect(await ensureTakeUrl(saved.id, runtime)).toBe('blob:take');

    setRecordingScope(recordingScope('s1', OWNER_B), runtime);
    expect(getRecordingLibraryState(runtime)).toHaveLength(0);
    expect(await ensureTakeUrl(saved.id, runtime)).toBe('');
    await expect(deleteTake(saved.id, runtime)).resolves.toBe(false);
    expect(active.rows.has(saved.id)).toBe(true);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:take');
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(getRecordingLibraryState(runtime)).toHaveLength(0);

    setRecordingScope(recordingScope('s1'), runtime);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(getRecordingLibraryState(runtime)).toEqual([{ ...saved, url: '' }]);
  });

  it('fails closed for a legacy ownerless row even when another account loads first', async () => {
    const active = fakeBackend(true);
    __setRecordingBackendForTests(active, runtime);
    await active.put({
      id: 'legacy-take',
      sessionId: 's1',
      blob: new Blob(['legacy'], { type: 'audio/webm' }),
      mimeType: 'audio/webm',
      sizeBytes: 6,
      durationSec: 2,
      createdAt: 50,
    });

    setRecordingScope(recordingScope('s1', OWNER_B), runtime);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(getRecordingLibraryState(runtime)).toHaveLength(0);

    setRecordingScope(recordingScope('s1'), runtime);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(getRecordingLibraryState(runtime)).toHaveLength(0);
  });

  it('deletes a saved take', async () => {
    setRecordingScope(recordingScope('s1'), runtime);
    await saveTake(take('s1', 100), runtime);
    const id = getRecordingLibraryState(runtime)[0]!.id;
    await expect(deleteTake(id, runtime)).resolves.toBe(true);
    expect(getRecordingLibraryState(runtime)).toHaveLength(0);
  });

  it('keeps a playing recording on screen when saving a newer take', async () => {
    const active = fakeBackend(true);
    __setRecordingBackendForTests(active, runtime);
    for (let index = 1; index <= 20; index += 1) {
      await active.put({ ...take('s1', index), id: `take-${index}` });
    }
    setRecordingScope(recordingScope('s1'), runtime);
    await vi.waitFor(() => expect(getRecordingLibraryState(runtime)).toHaveLength(20));
    await ensureTakeUrl('take-1', runtime);
    setTakePlaybackActive('take-1', true, runtime);

    await expect(saveTake(take('s1', 21), runtime)).resolves.toBe(true);

    expect(getRecordingLibraryState(runtime).find(({ id }) => id === 'take-1')?.url).toBe(
      'blob:take',
    );
    expect(getRecordingLibraryState(runtime)[0]?.createdAt).toBe(21);
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
  });

  it('keeps the current library when refreshing after a save cannot read storage', async () => {
    const active = fakeBackend(true);
    __setRecordingBackendForTests(active, runtime);
    setRecordingScope(recordingScope('s1'), runtime);
    await saveTake(take('s1', 100), runtime);
    const first = getRecordingLibraryState(runtime)[0]!;
    vi.spyOn(active, 'listBySession').mockRejectedValueOnce(new Error('IndexedDB unavailable'));

    await expect(saveTake(take('s1', 200), runtime)).resolves.toBe(true);

    expect(getRecordingLibraryState(runtime).map(({ createdAt }) => createdAt)).toEqual([200, 100]);
    expect(getRecordingLibraryState(runtime)[1]).toEqual(first);
    expect(active.rows.size).toBe(2);
  });

  it('releases a playback URL opened while its recording is being deleted', async () => {
    const active = fakeBackend(true);
    __setRecordingBackendForTests(active, runtime);
    setRecordingScope(recordingScope('s1'), runtime);
    await saveTake(take('s1', 100), runtime);
    const id = getRecordingLibraryState(runtime)[0]!.id;
    let finishDelete!: () => void;
    const deleting = new Promise<void>((resolve) => {
      finishDelete = resolve;
    });
    const remove = active.remove.bind(active);
    vi.spyOn(active, 'remove').mockImplementationOnce(async (removeId) => {
      await deleting;
      await remove(removeId);
    });

    const pending = deleteTake(id, runtime);
    await expect(ensureTakeUrl(id, runtime)).resolves.toBe('blob:take');
    finishDelete();
    await expect(pending).resolves.toBe(true);

    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:take');
    expect(getRecordingLibraryState(runtime)).toEqual([]);
  });

  it('ignores a catalog snapshot created before a recording was deleted', async () => {
    const active = fakeBackend(true);
    __setRecordingBackendForTests(active, runtime);
    setRecordingScope(recordingScope('s1'), runtime);
    await saveTake(take('s1', 100), runtime);
    const first = getRecordingLibraryState(runtime)[0]!;
    const list = active.listBySession.bind(active);
    let finishRefresh!: () => void;
    vi.spyOn(active, 'listBySession').mockImplementationOnce(async (...args) => {
      const snapshot = await list(...args);
      await new Promise<void>((resolve) => {
        finishRefresh = resolve;
      });
      return snapshot;
    });

    const saving = saveTake(take('s1', 200), runtime);
    await vi.waitFor(() => expect(finishRefresh).toBeTypeOf('function'));
    await expect(deleteTake(first.id, runtime)).resolves.toBe(true);
    finishRefresh();
    await expect(saving).resolves.toBe(true);

    expect(getRecordingLibraryState(runtime).map(({ createdAt }) => createdAt)).toEqual([200]);
  });

  it("purges every take of a deleted interview, across accounts, and keeps other sessions'", async () => {
    const active = fakeBackend(true);
    __setRecordingBackendForTests(active, runtime);
    setRecordingScope(recordingScope('s1'), runtime);
    await saveTake(take('s1', 100), runtime);
    await saveTake(take('s1', 200, OWNER_B), runtime);
    await saveTake(take('s2', 300), runtime);
    expect(getRecordingLibraryState(runtime)).toHaveLength(1);

    await expect(deleteTakesForSession('s1', runtime)).resolves.toBe(true);

    expect([...active.rows.values()].map((r) => r.sessionId)).toEqual(['s2']);
    expect(getRecordingLibraryState(runtime)).toHaveLength(0);
  });

  it('keeps the durable row and active take when deletion fails', async () => {
    const active = fakeBackend(true);
    active.remove = vi.fn().mockRejectedValue(new Error('IndexedDB unavailable'));
    __setRecordingBackendForTests(active, runtime);
    setRecordingScope(recordingScope('s1'), runtime);
    await saveTake(take('s1', 100), runtime);
    const id = getRecordingLibraryState(runtime)[0]!.id;
    await ensureTakeUrl(id, runtime);

    await expect(deleteTake(id, runtime)).resolves.toBe(false);

    expect(active.rows.has(id)).toBe(true);
    expect(getRecordingLibraryState(runtime)).toHaveLength(1);
    expect(URL.revokeObjectURL).not.toHaveBeenCalled();
  });

  it('isolates a failed Blob by account and session while preserving recovery', async () => {
    const active = fakeBackend(true);
    active.put = vi.fn().mockRejectedValue(new Error('quota exceeded'));
    __setRecordingBackendForTests(active, runtime);
    vi.mocked(URL.createObjectURL)
      .mockReturnValueOnce('blob:first-scope')
      .mockReturnValueOnce('blob:restored-scope');
    const confirm = vi.fn(() => true);
    vi.stubGlobal('confirm', confirm);
    setRecordingScope(recordingScope('s1'), runtime);

    const original = take('s1', 100);
    await expect(saveTake(original, runtime)).resolves.toBe(false);
    const failed = getFailedRecordingTakes(runtime)[0]!;
    expect(failed.sessionId).toBe('s1');
    expect(ensureFailedTakeUrl(failed.id, runtime)).toBe('blob:first-scope');
    expect(confirmPendingRecordingNavigation()).toBe(true);
    expect(confirm).toHaveBeenCalledOnce();

    setRecordingScope(recordingScope('s2'), runtime);
    expect(getFailedRecordingTakes(runtime)).toHaveLength(0);
    expect(ensureFailedTakeUrl(failed.id, runtime)).toBe('');
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:first-scope');
    confirm.mockClear();
    expect(confirmPendingRecordingNavigation()).toBe(true);
    expect(confirm).not.toHaveBeenCalled();

    setRecordingScope(recordingScope('s1', OWNER_B), runtime);
    expect(getFailedRecordingTakes(runtime)).toHaveLength(0);
    active.put = async (record) => {
      active.rows.set(record.id, record);
    };
    await expect(retryFailedTake(failed.id, runtime)).resolves.toBe(false);
    discardFailedTake(failed.id, runtime);

    setRecordingScope(recordingScope('s1'), runtime);
    expect(getFailedRecordingTakes(runtime)).toEqual([{ ...failed, url: '' }]);
    expect(confirmPendingRecordingNavigation()).toBe(true);
    expect(confirm).toHaveBeenCalledOnce();
    expect(ensureFailedTakeUrl(failed.id, runtime)).toBe('blob:restored-scope');
    await expect(retryFailedTake(failed.id, runtime)).resolves.toBe(true);
    expect(active.rows.get(failed.id)?.blob).toBe(original.blob);
    expect(getFailedRecordingTakes(runtime)).toHaveLength(0);
  });

  it('discards a retained failed take only on explicit action', async () => {
    const active = fakeBackend(true);
    active.put = vi.fn().mockRejectedValue(new Error('private mode'));
    __setRecordingBackendForTests(active, runtime);
    setRecordingScope(recordingScope('s1'), runtime);
    await saveTake(take('s1', 100), runtime);
    const failed = getFailedRecordingTakes(runtime)[0]!;
    ensureFailedTakeUrl(failed.id, runtime);

    discardFailedTake(failed.id, runtime);

    expect(getFailedRecordingTakes(runtime)).toHaveLength(0);
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:take');
  });

  it('keeps one recovery per scope and preserves older takes at the global bound', async () => {
    const active = fakeBackend(true);
    active.put = vi.fn().mockRejectedValue(new Error('quota exceeded'));
    __setRecordingBackendForTests(active, runtime);

    setRecordingScope(recordingScope('s1'), runtime);
    await expect(saveTake(take('s1', 100), runtime)).resolves.toBe(false);
    const ownerA = getFailedRecordingTakes(runtime)[0]!;

    setRecordingScope(recordingScope('s1', OWNER_B), runtime);
    await expect(saveTake(take('s1', 200, OWNER_B), runtime)).resolves.toBe(false);
    const ownerB = getFailedRecordingTakes(runtime)[0]!;
    expect(ownerB.createdAt).toBe(200);

    setRecordingScope(recordingScope('s1', OWNER_C), runtime);
    await expect(saveTake(take('s1', 300, OWNER_C), runtime)).resolves.toBe(false);
    expect(getFailedRecordingTakes(runtime)).toHaveLength(0);

    setRecordingScope(recordingScope('s1'), runtime);
    expect(getFailedRecordingTakes(runtime)).toEqual([ownerA]);
    setRecordingScope(recordingScope('s1', OWNER_B), runtime);
    expect(getFailedRecordingTakes(runtime)).toEqual([ownerB]);
    expect(MAX_FAILED_RECORDING_TAKES).toBe(2);
  });

  it('bounds failed Blob retention without evicting the first recovery take', async () => {
    const active = fakeBackend(true);
    active.put = vi.fn().mockRejectedValue(new Error('quota exceeded'));
    __setRecordingBackendForTests(active, runtime);
    setRecordingScope(recordingScope('s1'), runtime);

    await expect(saveTake(take('s1', 100), runtime)).resolves.toBe(false);
    const retained = getFailedRecordingTakes(runtime)[0]!;
    await expect(saveTake(take('s1', 200), runtime)).resolves.toBe(false);

    expect(MAX_FAILED_RECORDING_TAKES).toBe(2);
    expect(getFailedRecordingTakes(runtime)).toEqual([retained]);
  });

  it('does not retain a failed Blob larger than the recovery byte budget', async () => {
    const active = fakeBackend(true);
    active.put = vi.fn().mockRejectedValue(new Error('quota exceeded'));
    __setRecordingBackendForTests(active, runtime);
    setRecordingScope(recordingScope('s1'), runtime);

    await expect(
      saveTake({ ...take('s1', 100), sizeBytes: MAX_FAILED_RECORDING_BYTES + 1 }, runtime),
    ).resolves.toBe(false);

    expect(getFailedRecordingTakes(runtime)).toHaveLength(0);
  });

  it('loads durable recordings in pages of 20 and materializes no URLs up front', async () => {
    const active = fakeBackend(true);
    const get = vi.spyOn(active, 'get');
    __setRecordingBackendForTests(active, runtime);
    for (let createdAt = 1; createdAt <= 45; createdAt++) {
      await active.put({
        id: `take-${String(createdAt).padStart(2, '0')}`,
        ...take('s1', createdAt),
      });
    }

    setRecordingScope(recordingScope('s1'), runtime);
    await new Promise((resolve) => setTimeout(resolve, 0));
    expect(getRecordingLibraryState(runtime)).toHaveLength(20);
    expect(getRecordingLibraryState(runtime).every((row) => row.url === '')).toBe(true);
    expect(URL.createObjectURL).not.toHaveBeenCalled();
    expect(get).not.toHaveBeenCalled();
    expect(getRecordingLibraryHasMore(runtime)).toBe(true);

    await loadMoreRecordingTakes(runtime);
    expect(getRecordingLibraryState(runtime)).toHaveLength(40);
    await loadMoreRecordingTakes(runtime);
    expect(getRecordingLibraryState(runtime)).toHaveLength(45);
    expect(getRecordingLibraryHasMore(runtime)).toBe(false);
    expect(get).not.toHaveBeenCalled();
  });

  it('loads the next page for a different owner while an old page is pending', async () => {
    const active = fakeBackend(true);
    __setRecordingBackendForTests(active, runtime);
    for (const owner of [OWNER_A, OWNER_B]) {
      for (let index = 1; index <= 21; index += 1) {
        await active.put({ ...take('s1', index, owner), id: `${owner}-${index}` });
      }
    }
    setRecordingScope(recordingScope('s1'), runtime);
    await vi.waitFor(() => expect(getRecordingLibraryState(runtime)).toHaveLength(20));
    const list = active.listBySession.bind(active);
    let finishOldPage!: () => void;
    vi.spyOn(active, 'listBySession').mockImplementationOnce(async (...args) => {
      await new Promise<void>((resolve) => {
        finishOldPage = resolve;
      });
      return list(...args);
    });
    const oldPage = loadMoreRecordingTakes(runtime);

    setRecordingScope(recordingScope('s1', OWNER_B), runtime);
    await vi.waitFor(() => expect(getRecordingLibraryState(runtime)).toHaveLength(20));
    await loadMoreRecordingTakes(runtime);
    finishOldPage();
    await oldPage;

    expect(getRecordingLibraryState(runtime)).toHaveLength(21);
    expect(getRecordingLibraryState(runtime).every(({ id }) => id.startsWith(OWNER_B))).toBe(true);
  });

  it('keeps only recent playback URLs after more takes are opened', async () => {
    const active = fakeBackend(true);
    __setRecordingBackendForTests(active, runtime);
    for (let createdAt = 1; createdAt <= 9; createdAt++) {
      await active.put({ id: `take-${createdAt}`, ...take('s1', createdAt) });
    }
    let nextUrl = 0;
    vi.mocked(URL.createObjectURL).mockImplementation(() => `blob:take-${++nextUrl}`);

    setRecordingScope(recordingScope('s1'), runtime);
    await new Promise((resolve) => setTimeout(resolve, 0));
    const ids = getRecordingLibraryState(runtime).map((row) => row.id);
    for (const id of ids) await ensureTakeUrl(id, runtime);

    expect(getRecordingLibraryState(runtime).find((row) => row.id === ids[0])?.url).toBe('');
    expect(getRecordingLibraryState(runtime).find((row) => row.id === ids[8])?.url).toBe(
      'blob:take-9',
    );
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:take-1');
  });

  it('evicts inactive playback URLs when their retained bytes exceed one full take', async () => {
    const active = fakeBackend(true);
    __setRecordingBackendForTests(active, runtime);
    for (let createdAt = 1; createdAt <= 3; createdAt++) {
      await active.put({
        id: `take-${createdAt}`,
        ...take('s1', createdAt),
        sizeBytes: 60 * 1024 * 1024,
      });
    }
    let nextUrl = 0;
    vi.mocked(URL.createObjectURL).mockImplementation(() => `blob:take-${++nextUrl}`);

    setRecordingScope(recordingScope('s1'), runtime);
    await new Promise((resolve) => setTimeout(resolve, 0));
    const ids = getRecordingLibraryState(runtime).map((row) => row.id);
    for (const id of ids) await ensureTakeUrl(id, runtime);

    expect(getRecordingLibraryState(runtime).find((row) => row.id === ids[0])?.url).toBe('');
    expect(getRecordingLibraryState(runtime).find((row) => row.id === ids[1])?.url).toBe(
      'blob:take-2',
    );
    expect(getRecordingLibraryState(runtime).find((row) => row.id === ids[2])?.url).toBe(
      'blob:take-3',
    );
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:take-1');
  });

  it('keeps a playing take while evicting older inactive playback URLs', async () => {
    const active = fakeBackend(true);
    __setRecordingBackendForTests(active, runtime);
    for (let createdAt = 1; createdAt <= 9; createdAt++) {
      await active.put({ id: `take-${createdAt}`, ...take('s1', createdAt) });
    }
    let nextUrl = 0;
    vi.mocked(URL.createObjectURL).mockImplementation(() => `blob:take-${++nextUrl}`);

    setRecordingScope(recordingScope('s1'), runtime);
    await new Promise((resolve) => setTimeout(resolve, 0));
    const ids = getRecordingLibraryState(runtime).map((row) => row.id);
    await ensureTakeUrl(ids[0]!, runtime);
    setTakePlaybackActive(ids[0]!, true, runtime);
    for (const id of ids.slice(1)) await ensureTakeUrl(id, runtime);

    expect(getRecordingLibraryState(runtime).find((row) => row.id === ids[0])?.url).toBe(
      'blob:take-1',
    );
    expect(getRecordingLibraryState(runtime).find((row) => row.id === ids[1])?.url).toBe('');
    setTakePlaybackActive(ids[0]!, false, runtime);
  });

  it('releases an older playing URL when a newer take becomes active', async () => {
    const active = fakeBackend(true);
    __setRecordingBackendForTests(active, runtime);
    for (let createdAt = 1; createdAt <= 9; createdAt++) {
      await active.put({ id: `take-${createdAt}`, ...take('s1', createdAt) });
    }
    let nextUrl = 0;
    vi.mocked(URL.createObjectURL).mockImplementation(() => `blob:take-${++nextUrl}`);

    setRecordingScope(recordingScope('s1'), runtime);
    await new Promise((resolve) => setTimeout(resolve, 0));
    const ids = getRecordingLibraryState(runtime).map((row) => row.id);
    await ensureTakeUrl(ids[0]!, runtime);
    await ensureTakeUrl(ids[1]!, runtime);
    setTakePlaybackActive(ids[0]!, true, runtime);
    setTakePlaybackActive(ids[1]!, true, runtime);
    for (const id of ids.slice(2)) await ensureTakeUrl(id, runtime);

    expect(getRecordingLibraryState(runtime).find((row) => row.id === ids[0])?.url).toBe('');
    expect(getRecordingLibraryState(runtime).find((row) => row.id === ids[1])?.url).toBe(
      'blob:take-2',
    );
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:take-1');
  });

  it('trims large audio as soon as playback switches', async () => {
    const active = fakeBackend(true);
    __setRecordingBackendForTests(active, runtime);
    for (let createdAt = 1; createdAt <= 2; createdAt++) {
      await active.put({
        id: `take-${createdAt}`,
        ...take('s1', createdAt),
        sizeBytes: 70 * 1024 * 1024,
      });
    }
    let nextUrl = 0;
    vi.mocked(URL.createObjectURL).mockImplementation(() => `blob:take-${++nextUrl}`);

    setRecordingScope(recordingScope('s1'), runtime);
    await new Promise((resolve) => setTimeout(resolve, 0));
    const ids = getRecordingLibraryState(runtime).map((row) => row.id);
    await ensureTakeUrl(ids[0]!, runtime);
    setTakePlaybackActive(ids[0]!, true, runtime);
    await ensureTakeUrl(ids[1]!, runtime);
    setTakePlaybackActive(ids[1]!, true, runtime);

    expect(getRecordingLibraryState(runtime).find((row) => row.id === ids[0])?.url).toBe('');
    expect(getRecordingLibraryState(runtime).find((row) => row.id === ids[1])?.url).toBe(
      'blob:take-2',
    );
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:take-1');
  });

  it('does not create a playback URL after the account changes during a read', async () => {
    const active = fakeBackend(true);
    __setRecordingBackendForTests(active, runtime);
    await active.put({ id: 'take-1', ...take('s1', 1) });
    setRecordingScope(recordingScope('s1'), runtime);
    await new Promise((resolve) => setTimeout(resolve, 0));

    let release!: (record: Rec) => void;
    active.get = vi.fn(
      () =>
        new Promise<Rec>((resolve) => {
          release = resolve;
        }),
    );
    const pending = ensureTakeUrl('take-1', runtime);
    setRecordingScope(recordingScope('s1', OWNER_B), runtime);
    release(active.rows.get('take-1')!);

    await expect(pending).resolves.toBe('');
    expect(URL.createObjectURL).not.toHaveBeenCalled();
  });

  it('falls back (no-op save, empty list) when the backend is unavailable', async () => {
    __setRecordingBackendForTests(fakeBackend(false), runtime);
    __resetRecordingLibraryForTests(runtime);
    setRecordingScope(recordingScope('s1'), runtime);
    expect(await saveTake(take('s1', 100), runtime)).toBe(false);
    expect(getRecordingLibraryState(runtime)).toHaveLength(0);
  });

  it('settles a blocked database save and retains one recoverable take', async () => {
    const close = vi.fn();
    const request = {
      onblocked: null as (() => void) | null,
      onsuccess: null as (() => void) | null,
      result: { close },
    };
    const open = vi.fn(() => request);
    vi.stubGlobal('indexedDB', { open });
    __setRecordingBackendForTests(null, runtime);

    const pending = saveTake(take('s1', 100), runtime);
    request.onblocked?.();
    await expect(pending).resolves.toBe(false);
    setRecordingScope(recordingScope('s1'), runtime);
    expect(getFailedRecordingTakes(runtime)).toHaveLength(1);
    expect(open).toHaveBeenCalledTimes(1);

    request.onsuccess?.();
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('times out a stalled database save and backs off from another open', async () => {
    vi.useFakeTimers();
    const close = vi.fn();
    const request = { onsuccess: null as (() => void) | null, result: { close } };
    const open = vi.fn(() => request);
    vi.stubGlobal('indexedDB', { open });
    __setRecordingBackendForTests(null, runtime);

    const pending = saveTake(take('s1', 100), runtime);
    await vi.advanceTimersByTimeAsync(10_000);
    await expect(pending).resolves.toBe(false);
    await expect(saveTake(take('s1', 200), runtime)).resolves.toBe(false);
    expect(open).toHaveBeenCalledTimes(1);

    request.onsuccess?.();
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('aborts a stalled recording write and settles the save', async () => {
    vi.useFakeTimers();
    const tx = {
      onabort: null as (() => void) | null,
      objectStore: () => ({ put: vi.fn() }),
      abort: vi.fn(),
      error: null,
    };
    const close = vi.fn();
    const request = {
      onsuccess: null as (() => void) | null,
      result: { transaction: () => tx, close },
    };
    vi.stubGlobal('indexedDB', { open: () => request });
    __setRecordingBackendForTests(null, runtime);

    const pending = saveTake(take('s1', 100), runtime);
    request.onsuccess?.();
    await vi.advanceTimersByTimeAsync(30_000);
    await expect(pending).resolves.toBe(false);
    expect(tx.abort).toHaveBeenCalledTimes(1);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('settles a recording write when IndexedDB aborts its transaction', async () => {
    const tx = {
      onabort: null as (() => void) | null,
      objectStore: () => ({ put: vi.fn() }),
      error: null,
    };
    const close = vi.fn();
    const request = {
      onsuccess: null as (() => void) | null,
      result: { transaction: () => tx, close },
    };
    vi.stubGlobal('indexedDB', { open: () => request });
    __setRecordingBackendForTests(null, runtime);

    const pending = saveTake(take('s1', 100), runtime);
    request.onsuccess?.();
    await Promise.resolve();
    tx.onabort?.();
    await expect(pending).resolves.toBe(false);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('aborts a stalled recording list and releases its database connection', async () => {
    vi.useFakeTimers();
    const read = { onsuccess: null as (() => void) | null };
    const tx = {
      objectStore: () => ({ index: () => ({ openCursor: () => read }) }),
      abort: vi.fn(),
      error: null,
    };
    const close = vi.fn();
    const request = {
      onsuccess: null as (() => void) | null,
      result: { transaction: () => tx, close },
    };
    vi.stubGlobal('indexedDB', { open: () => request });
    vi.stubGlobal('IDBKeyRange', { bound: () => ({}) });
    __setRecordingBackendForTests(null, runtime);

    setRecordingScope(recordingScope('s1'), runtime);
    request.onsuccess?.();
    for (let i = 0; i < 8 && !read.onsuccess; i++) await Promise.resolve();
    expect(read.onsuccess).toBeTypeOf('function');
    await vi.advanceTimersByTimeAsync(30_000);
    expect(tx.abort).toHaveBeenCalledTimes(1);
    expect(close).toHaveBeenCalledTimes(1);
  });

  it('releases a completed recording list without a later timeout', async () => {
    vi.useFakeTimers();
    const read = { onsuccess: null as (() => void) | null, result: null };
    const tx = {
      objectStore: () => ({ index: () => ({ openCursor: () => read }) }),
      abort: vi.fn(),
    };
    const close = vi.fn();
    const request = {
      onsuccess: null as (() => void) | null,
      result: { transaction: () => tx, close },
    };
    vi.stubGlobal('indexedDB', { open: () => request });
    vi.stubGlobal('IDBKeyRange', { bound: () => ({}) });
    __setRecordingBackendForTests(null, runtime);

    setRecordingScope(recordingScope('s1'), runtime);
    request.onsuccess?.();
    for (let i = 0; i < 8 && !read.onsuccess; i++) await Promise.resolve();
    read.onsuccess?.();
    await Promise.resolve();
    expect(close).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(30_000);
    expect(tx.abort).not.toHaveBeenCalled();
  });
});
