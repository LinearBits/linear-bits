/**
 * @vitest-environment happy-dom
 */
import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import type { Frame } from '@/core/types';
import { ReplayStoreProvider, useReplayActionsOptional, useReplayStore } from './replayStore';

const wrapper = ({ children }: { children: ReactNode }) => (
  <ReplayStoreProvider>{children}</ReplayStoreProvider>
);

const frame = (caption: string): Frame => ({
  move: { type: 'step', note: '', caption },
  state: caption,
});

describe('ReplayStoreProvider', () => {
  it('keeps its value when a rebuild publishes the same frames', () => {
    const a = frame('a');
    const b = frame('b');
    const { result } = renderHook(() => useReplayStore(), { wrapper });

    act(() => result.current.setTransformedFrames([a, b]));
    const published = result.current;

    // A fresh array with the same frames — or another empty array — is not a
    // change, so consumers must not re-render for it.
    act(() => result.current.setTransformedFrames([a, b]));
    expect(result.current).toBe(published);

    act(() => result.current.setTransformedFrames([]));
    const empty = result.current;
    act(() => result.current.setTransformedFrames([]));
    expect(result.current).toBe(empty);
  });

  it('publishes a copy when the frames change', () => {
    const input = [frame('a')];
    const { result } = renderHook(() => useReplayStore(), { wrapper });

    act(() => result.current.setTransformedFrames(input));
    expect(result.current.transformedFrames).toEqual(input);
    expect(result.current.transformedFrames).not.toBe(input);

    act(() => result.current.setTransformedFrames([frame('a'), frame('b')]));
    expect(result.current.transformedFrames).toHaveLength(2);
  });

  it('keeps action-only consumers idle when replay frames change', () => {
    let renders = 0;
    const { result } = renderHook(
      () => {
        renders += 1;
        return useReplayActionsOptional();
      },
      { wrapper },
    );

    expect(result.current).not.toBeNull();
    act(() => result.current?.setTransformedFrames([frame('a')]));
    act(() => result.current?.setTrace('trace'));
    expect(renders).toBe(1);
  });
});
