import { beforeEach, describe, expect, it, vi } from 'vitest';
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

beforeEach(() => {
  resetSyncStatus();
});

describe('syncStatus', () => {
  it('keeps one store healthy push from erasing another store permanent failure', () => {
    setSyncStatus(FAILED, 'linear-pad:learner-notes');
    setSyncStatus(SYNCED, 'linear-pad:srs-deck');

    // Six engines share this module. Flattening them meant the last writer won and
    // the UI went back to claiming everything was saved.
    expect(getSyncStatus()).toEqual(FAILED);
    expect(syncHasUnsavedWork()).toBe(true);
    expect(getSyncStatusFor('linear-pad:srs-deck')).toEqual(SYNCED);
    expect(getSyncStatusFor('linear-pad:learner-notes')).toEqual(FAILED);
  });

  it('reports healthy again only once the failing store recovers', () => {
    setSyncStatus(FAILED, 'linear-pad:learner-notes');
    setSyncStatus(SYNCED, 'linear-pad:srs-deck');
    setSyncStatus(SYNCED, 'linear-pad:learner-notes');

    expect(getSyncStatus()).toEqual(SYNCED);
    expect(syncHasUnsavedWork()).toBe(false);
  });

  it('ranks pending below signed-out and signed-out below error', () => {
    setSyncStatus({ health: 'pending', status: 0, code: '' }, 'a');
    expect(getSyncStatus().health).toBe('pending');
    setSyncStatus({ health: 'signed-out', status: 401, code: 'unauthorized' }, 'b');
    expect(getSyncStatus().health).toBe('signed-out');
    setSyncStatus(FAILED, 'c');
    expect(getSyncStatus().health).toBe('error');
  });

  it('resets one store without touching the others', () => {
    setSyncStatus(FAILED, 'a');
    setSyncStatus({ health: 'pending', status: 0, code: '' }, 'b');
    resetSyncStatus('a');

    expect(getSyncStatusFor('a')).toEqual(IDLE);
    expect(getSyncStatus().health).toBe('pending');
  });

  it('returns a stable snapshot object so useSyncExternalStore cannot loop', () => {
    setSyncStatus(SYNCED, 'a');
    expect(getSyncStatus()).toBe(getSyncStatus());
  });

  it('notifies subscribers when the aggregate changes', () => {
    const listener = vi.fn();
    const unsubscribe = subscribeSyncStatus(listener);
    setSyncStatus(SYNCED, 'a');
    expect(listener).toHaveBeenCalledWith(SYNCED);

    // A second store reporting the same health leaves the aggregate untouched.
    listener.mockClear();
    setSyncStatus(SYNCED, 'b');
    expect(listener).not.toHaveBeenCalled();
    unsubscribe();
  });
});
