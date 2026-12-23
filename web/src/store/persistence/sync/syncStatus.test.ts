import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import {
  getSyncStatus,
  getSyncStatusFor,
  resetSyncStatus,
  setSyncStatus,
  subscribeSyncStatus,
  syncHasUnsavedWork,
} from './syncStatus';

const IDLE = { health: 'idle', status: 0, code: '' } as const;
const SYNCED = { health: 'synced', status: 200, code: '' } as const;
const FAILED = { health: 'error', status: 400, code: 'bad_request' } as const;

let runtime: AppRuntime;

beforeEach(() => {
  runtime = createTestRuntime();
  resetSyncStatus(undefined, runtime);
});

afterEach(() => {
  resetSyncStatus(undefined, runtime, true);
});

describe('syncStatus', () => {
  it('keeps one store healthy push from erasing another store permanent failure', () => {
    setSyncStatus(FAILED, 'linear-pad:learner-notes', runtime);
    setSyncStatus(SYNCED, 'linear-pad:srs-deck', runtime);

    // Six engines share this module. Flattening them meant the last writer won and
    // the UI went back to claiming everything was saved.
    expect(getSyncStatus(runtime)).toEqual(FAILED);
    expect(syncHasUnsavedWork(getSyncStatus(runtime))).toBe(true);
    expect(getSyncStatusFor('linear-pad:srs-deck', runtime)).toEqual(SYNCED);
    expect(getSyncStatusFor('linear-pad:learner-notes', runtime)).toEqual(FAILED);
  });

  it('reports healthy again only once the failing store recovers', () => {
    setSyncStatus(FAILED, 'linear-pad:learner-notes', runtime);
    setSyncStatus(SYNCED, 'linear-pad:srs-deck', runtime);
    setSyncStatus(SYNCED, 'linear-pad:learner-notes', runtime);

    expect(getSyncStatus(runtime)).toEqual(SYNCED);
    expect(syncHasUnsavedWork(getSyncStatus(runtime))).toBe(false);
  });

  it('ranks pending below signed-out and signed-out below error', () => {
    setSyncStatus({ health: 'pending', status: 0, code: '' }, 'a', runtime);
    expect(getSyncStatus(runtime).health).toBe('pending');
    setSyncStatus({ health: 'signed-out', status: 401, code: 'unauthorized' }, 'b', runtime);
    expect(getSyncStatus(runtime).health).toBe('signed-out');
    setSyncStatus(FAILED, 'c', runtime);
    expect(getSyncStatus(runtime).health).toBe('error');
  });

  it('resets one store without touching the others', () => {
    setSyncStatus(FAILED, 'a', runtime);
    setSyncStatus({ health: 'pending', status: 0, code: '' }, 'b', runtime);
    resetSyncStatus('a', runtime);

    expect(getSyncStatusFor('a', runtime)).toEqual(IDLE);
    expect(getSyncStatus(runtime).health).toBe('pending');
  });

  it('returns a stable snapshot object so useSyncExternalStore cannot loop', () => {
    setSyncStatus(SYNCED, 'a', runtime);
    expect(getSyncStatus(runtime)).toBe(getSyncStatus(runtime));
  });

  it('notifies subscribers when the aggregate changes', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeSyncStatus(listener, runtime);
    setSyncStatus(SYNCED, 'a', runtime);
    expect(listener).toHaveBeenCalledWith(SYNCED);

    // A second store reporting the same health leaves the aggregate untouched.
    listener.mockClear();
    setSyncStatus(SYNCED, 'b', runtime);
    expect(listener).not.toHaveBeenCalled();
    unsubscribe();
  });
});
