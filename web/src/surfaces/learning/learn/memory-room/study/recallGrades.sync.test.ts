/** @vitest-environment happy-dom */
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  applyRecallLogFromSync,
  MEMORY_ROOM_RECALL_LOG_KEY,
  readRecallLogForSync,
  recallAttemptsFor,
  recordRecallAttempt,
  removeRecallAttempt,
  resetMemoryRoomRecallLogForTests,
  useRecallAttempts,
} from './recallGrades';
import { onStudyLocalWrite, readStudyTombstones, recallTombstoneKey } from './studySyncLedger';

afterEach(() => {
  resetMemoryRoomRecallLogForTests();
  localStorage.clear();
  vi.useRealTimers();
});

describe('recallGrades sync surface', () => {
  it('stamps each write for the account merge without showing the stamp to readers', () => {
    vi.useFakeTimers();
    vi.setSystemTime(5_000);
    recordRecallAttempt('two-sum', { at: 1_000, grades: ['got', null, null, null] });
    vi.setSystemTime(6_000);
    // The session amends its own record: same start time, a later write.
    recordRecallAttempt('two-sum', { at: 1_000, grades: ['got', 'missed', null, null] });

    expect(recallAttemptsFor('two-sum')).toEqual([
      { at: 1_000, grades: ['got', 'missed', null, null] },
    ]);
    expect(readRecallLogForSync()).toEqual({
      'two-sum': [{ at: 1_000, grades: ['got', 'missed', null, null], u: 6_000 }],
    });
  });

  it('reads a log written before stamps existed', () => {
    localStorage.setItem(
      MEMORY_ROOM_RECALL_LOG_KEY,
      JSON.stringify({ 'two-sum': [{ at: 1_000, grades: ['got'] }] }),
    );

    expect(readRecallLogForSync()).toEqual({ 'two-sum': [{ at: 1_000, grades: ['got'] }] });
    expect(recallAttemptsFor('two-sum')).toEqual([{ at: 1_000, grades: ['got'] }]);
  });

  it('leaves a tombstone when an attempt is withdrawn, and lifts it if the session grades again', () => {
    vi.useFakeTimers();
    vi.setSystemTime(5_000);
    recordRecallAttempt('two-sum', { at: 1_000, grades: ['got', null, null, null] });
    const heard = vi.fn();
    const stop = onStudyLocalWrite(heard);

    vi.setSystemTime(7_000);
    removeRecallAttempt('two-sum', 1_000);
    expect(readStudyTombstones().recall).toEqual({ [recallTombstoneKey('two-sum', 1_000)]: 7_000 });
    expect(heard).toHaveBeenCalledTimes(1);

    // Withdrawing something that is not there is not a learner write.
    removeRecallAttempt('two-sum', 1_000);
    removeRecallAttempt('three-sum', 2_000);
    expect(heard).toHaveBeenCalledTimes(1);

    recordRecallAttempt('two-sum', { at: 1_000, grades: ['missed', null, null, null] });
    stop();
    expect(readStudyTombstones().recall).toEqual({});
    expect(heard).toHaveBeenCalledTimes(2);
  });

  it('applies an account-held log without announcing it as a learner write', () => {
    recordRecallAttempt('stale', { at: 1, grades: ['got'] });
    const { result } = renderHook(() => useRecallAttempts('two-sum'));
    const heard = vi.fn();
    const stop = onStudyLocalWrite(heard);

    act(() => applyRecallLogFromSync({ 'two-sum': [{ at: 1_000, grades: ['got'], u: 2_000 }] }));

    expect(result.current).toEqual([{ at: 1_000, grades: ['got'] }]);
    expect(recallAttemptsFor('stale')).toEqual([]);

    act(() => applyRecallLogFromSync({}));
    stop();

    expect(result.current).toEqual([]);
    expect(localStorage.getItem(MEMORY_ROOM_RECALL_LOG_KEY)).toBeNull();
    expect(heard).not.toHaveBeenCalled();
  });
});
