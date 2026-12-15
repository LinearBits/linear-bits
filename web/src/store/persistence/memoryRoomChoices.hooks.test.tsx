/** @vitest-environment happy-dom */
import { act, cleanup, render, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import {
  chooseMemoryRoom,
  resetMemoryRoomChoicesForTests,
  useMemoryRoomChoice,
  useMemoryRoomChoices,
} from './memoryRoomChoices';
import { STORAGE_KEYS } from '@/store/storageKeys';

afterEach(() => {
  cleanup();
  localStorage.clear();
  resetMemoryRoomChoicesForTests();
});

describe('memory room choice hooks', () => {
  it('re-renders a single-door reader only for its own pick', () => {
    let renders = 0;
    function Reader() {
      renders += 1;
      return (
        <span data-testid="room-choice">{useMemoryRoomChoice('two-sum-sorted') ?? 'none'}</span>
      );
    }
    const { getByTestId } = render(<Reader />);
    expect(renders).toBe(1);

    act(() => chooseMemoryRoom('three-sum', 'problem-lighthouse', 1_800_000_000_000));
    expect(renders).toBe(1);

    act(() => chooseMemoryRoom('two-sum-sorted', 'problem-lighthouse', 1_800_000_000_001));
    expect(renders).toBe(2);
    expect(getByTestId('room-choice').textContent).toBe('problem-lighthouse');
  });

  it('keeps the flat map identity until the store moves', () => {
    const { result, rerender } = renderHook(() => useMemoryRoomChoices());
    const first = result.current[0];

    rerender();
    expect(result.current[0]).toBe(first);

    act(() => chooseMemoryRoom('two-sum-sorted', 'problem-lighthouse', 1_800_000_000_000));
    expect(result.current[0]).not.toBe(first);
    expect(result.current[0]['two-sum-sorted']).toBe('problem-lighthouse');
  });

  it('reads a pick saved under the curated id from a door that names its legacy alias', () => {
    // `imp-26-subsets` is a legacy alias of `subsets`; picks are stored under the curated id.
    act(() => chooseMemoryRoom('imp-26-subsets', 'problem-lighthouse', 1_800_000_000_000));
    expect(renderHook(() => useMemoryRoomChoice('imp-26-subsets')).result.current).toBe(
      'problem-lighthouse',
    );
    expect(renderHook(() => useMemoryRoomChoice('subsets')).result.current).toBe(
      'problem-lighthouse',
    );
  });

  it('reads a pick stored under a legacy alias by an older client under the curated id', () => {
    localStorage.setItem(
      STORAGE_KEYS.MEMORY_ROOM_CHOICES,
      JSON.stringify({
        version: 1,
        choices: { 'imp-26-subsets': { roomId: 'problem-lighthouse', chosenAt: 5 } },
      }),
    );
    resetMemoryRoomChoicesForTests();
    expect(renderHook(() => useMemoryRoomChoice('subsets')).result.current).toBe(
      'problem-lighthouse',
    );
    expect(renderHook(() => useMemoryRoomChoices()).result.current[0]).toEqual({
      subsets: 'problem-lighthouse',
    });
  });
});
