/** @vitest-environment happy-dom */
import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  applyDrillLogFromSync,
  drillScoresFor,
  MEMORY_ROOM_DRILL_SCORES_KEY,
  readDrillLogForSync,
  recordDrillScore,
  resetMemoryRoomDrillScoresForTests,
  useDrillScores,
} from './drillScores';
import { onStudyLocalWrite } from './studySyncLedger';

afterEach(() => {
  resetMemoryRoomDrillScoresForTests();
  localStorage.clear();
});

describe('drillScores sync surface', () => {
  it('announces a recorded score and exposes the log as stored', () => {
    const heard = vi.fn();
    const stop = onStudyLocalWrite(heard);

    recordDrillScore('two-sum', { at: 1_000, kind: 'dots', score: 0.5, rounds: 4, ms: 4200.5 });
    recordDrillScore('', { at: 2_000, kind: 'pairs', score: 1, rounds: 1 });
    stop();

    expect(heard).toHaveBeenCalledTimes(1);
    expect(readDrillLogForSync()).toEqual({
      'two-sum': [{ at: 1_000, kind: 'dots', score: 0.5, rounds: 4, ms: 4200.5 }],
    });
  });

  it('applies an account-held log without announcing it as a learner write', () => {
    recordDrillScore('stale', { at: 1, kind: 'pairs', score: 1, rounds: 1 });
    const { result } = renderHook(() => useDrillScores('two-sum'));
    const heard = vi.fn();
    const stop = onStudyLocalWrite(heard);

    act(() =>
      applyDrillLogFromSync({ 'two-sum': [{ at: 1_000, kind: 'blitz', score: 1, rounds: 1 }] }),
    );

    expect(result.current).toEqual([{ at: 1_000, kind: 'blitz', score: 1, rounds: 1 }]);
    expect(drillScoresFor('stale')).toEqual([]);

    // Emptying the store must not keep serving the previous account's rows.
    act(() => applyDrillLogFromSync({}));
    stop();

    expect(result.current).toEqual([]);
    expect(localStorage.getItem(MEMORY_ROOM_DRILL_SCORES_KEY)).toBeNull();
    expect(heard).not.toHaveBeenCalled();
  });
});
