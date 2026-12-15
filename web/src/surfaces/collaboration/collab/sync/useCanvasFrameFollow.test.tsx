/** @vitest-environment happy-dom */
import { render, renderHook } from '@testing-library/react';
import { useState } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { InterviewRuntime } from '@/lib/session/types';
import { useCanvasFrameFollow } from './useCanvasFrameFollow';

const mocks = vi.hoisted(() => ({
  player: { index: 0, isPlaying: false, goTo: () => {} },
  runtime: { hostFrameFollow: true } as Record<string, unknown>,
  patches: 0,
  /** Re-renders the harness after a patch, as the live provider does. */
  onPatch: null as (() => void) | null,
}));

vi.mock('@/lib/canvas/canvasContext', () => ({
  useCanvasFrame: () => ({ player: mocks.player }),
}));

vi.mock('../canvasCollabContext', () => ({
  useCanvasCollabOptional: () => ({
    isHost: true,
    isCollaborating: true,
    session: { kind: 'interview', interviewRuntime: mocks.runtime },
    patchInterviewRuntime: (reduce: (r: InterviewRuntime) => InterviewRuntime) => {
      const current = mocks.runtime as unknown as InterviewRuntime;
      const next = reduce(current);
      if (next === current) return;
      mocks.patches += 1;
      mocks.runtime = next as unknown as Record<string, unknown>;
      // A runaway loop must fail the test, not hang it.
      if (mocks.patches < 50) mocks.onPatch?.();
    },
  }),
}));

function playback() {
  return mocks.runtime.playback as { index: number; playing: boolean } | undefined;
}

describe('useCanvasFrameFollow host publishing', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    mocks.player = { index: 0, isPlaying: false, goTo: () => {} };
    mocks.runtime = { hostFrameFollow: true };
    mocks.patches = 0;
    mocks.onPatch = null;
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('caps state frames while playing and still lands on the newest frame', () => {
    const { rerender } = renderHook(() => useCanvasFrameFollow('viz-1'));
    expect(playback()).toMatchObject({ index: 0, playing: false });

    mocks.player = { ...mocks.player, isPlaying: true };
    rerender();
    expect(playback()).toMatchObject({ index: 0, playing: true });
    const afterPlay = mocks.patches;

    // 4x playback: a frame every 25 ms for one second.
    for (let i = 1; i <= 40; i += 1) {
      vi.advanceTimersByTime(25);
      mocks.player = { ...mocks.player, index: i };
      rerender();
    }
    vi.advanceTimersByTime(250);

    expect(mocks.patches - afterPlay).toBeLessThanOrEqual(6);
    expect(playback()).toMatchObject({ index: 40, playing: true });
  });

  it('publishes a pause and a scrub at once', () => {
    mocks.player = { ...mocks.player, isPlaying: true };
    const { rerender } = renderHook(() => useCanvasFrameFollow('viz-1'));
    mocks.player = { ...mocks.player, index: 3 };
    rerender();
    mocks.player = { ...mocks.player, index: 4, isPlaying: false };
    rerender();
    expect(playback()).toMatchObject({ index: 4, playing: false });

    mocks.player = { ...mocks.player, index: 9 };
    rerender();
    expect(playback()).toMatchObject({ index: 9, playing: false });
  });

  // Each publish changes the session, and the collab value with it. Keyed on
  // that value, every panel re-ran its publish on the other's and took the
  // playback back: an endless effect → state frame loop.
  it('lets two visualizers publish without taking the playback from each other', () => {
    function Panels() {
      const [, setTick] = useState(0);
      mocks.onPatch = () => setTick((n) => n + 1);
      useCanvasFrameFollow('viz-1');
      useCanvasFrameFollow('viz-2');
      return null;
    }
    render(<Panels />);
    expect(mocks.patches).toBeLessThanOrEqual(2);
    expect(playback()).toMatchObject({ index: 0, playing: false });
  });
});
