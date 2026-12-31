import { act, createElement, useEffect } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { usePlayer, type Player } from './usePlayer';

/** BASE_MS / speed=1 in usePlayer. */
const FRAME_MS = 1100;

type Harness = {
  get: () => Player;
  setSequence: (total: number, sequenceKey?: unknown) => void;
  unmount: () => void;
};

function mountPlayer(
  total: number,
  sequenceKey?: unknown,
  onRender?: (player: Player) => void,
): Harness {
  let latest: Player | null = null;
  function Probe({ frames, seqKey }: { frames: number; seqKey?: unknown }) {
    const player = usePlayer(frames, seqKey);
    onRender?.(player);
    useEffect(() => {
      latest = player;
    });
    latest = player;
    return null;
  }

  const host = document.createElement('div');
  document.body.appendChild(host);
  let root: Root | null = createRoot(host);

  const draw = (frames: number, seqKey?: unknown) => {
    act(() => {
      root!.render(createElement(Probe, { frames, seqKey }));
    });
  };

  draw(total, sequenceKey);

  return {
    get: () => {
      if (!latest) throw new Error('player not mounted');
      return latest;
    },
    setSequence: draw,
    unmount: () => {
      act(() => {
        root?.unmount();
      });
      root = null;
      host.remove();
    },
  };
}

describe('usePlayer (scheduled playback)', () => {
  let now = 0;
  let timerId = 0;
  const callbacks = new Map<number, { due: number; callback: () => void }>();

  beforeEach(() => {
    now = 0;
    timerId = 0;
    callbacks.clear();

    vi.stubGlobal('performance', {
      now: () => now,
    });
    vi.stubGlobal('setTimeout', (callback: () => void, delay = 0) => {
      const id = ++timerId;
      callbacks.set(id, { due: now + delay, callback });
      return id;
    });
    vi.stubGlobal('clearTimeout', (id: number) => {
      callbacks.delete(id);
    });
  });

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  function flushTimers(dtMs: number) {
    now += dtMs;
    const pending = [...callbacks.entries()].filter(([, task]) => task.due <= now);
    for (const [id] of pending) callbacks.delete(id);
    act(() => {
      for (const [, task] of pending) task.callback();
    });
  }

  it('keeps the controller stable across unrelated parent renders', () => {
    const key = {};
    const h = mountPlayer(5, key);
    const first = h.get();

    h.setSequence(5, key);
    expect(h.get()).toBe(first);

    act(() => h.get().next());
    expect(h.get()).not.toBe(first);
    h.unmount();
  });

  it('next / prev / goTo move index and pause', () => {
    const h = mountPlayer(5);
    expect(h.get().index).toBe(0);
    expect(h.get().total).toBe(5);

    act(() => h.get().next());
    expect(h.get().index).toBe(1);
    expect(h.get().isPlaying).toBe(false);

    act(() => h.get().next());
    expect(h.get().index).toBe(2);

    act(() => h.get().prev());
    expect(h.get().index).toBe(1);

    act(() => h.get().goTo(4));
    expect(h.get().index).toBe(4);

    act(() => h.get().goTo(99));
    expect(h.get().index).toBe(4);

    h.unmount();
  });

  it('play advances when accumulated delta >= frame threshold', () => {
    const h = mountPlayer(4);
    act(() => h.get().togglePlay());
    expect(h.get().isPlaying).toBe(true);

    // No callback runs before the next visible frame is due.
    const firstWakeup = timerId;
    flushTimers(100);
    expect(h.get().index).toBe(0);
    expect(timerId).toBe(firstWakeup);
    expect(callbacks.size).toBe(1);

    flushTimers(FRAME_MS);
    expect(h.get().index).toBe(1);

    flushTimers(FRAME_MS);
    expect(h.get().index).toBe(2);

    h.unmount();
  });

  it('pause cancels the pending playback wakeup', () => {
    const h = mountPlayer(5);
    act(() => h.get().togglePlay());
    flushTimers(FRAME_MS);
    expect(h.get().index).toBe(1);

    act(() => h.get().togglePlay());
    expect(h.get().isPlaying).toBe(false);
    const afterPause = h.get().index;

    flushTimers(FRAME_MS * 3);
    expect(h.get().index).toBe(afterPause);

    h.unmount();
  });

  it('uses the selected speed for the next wakeup', () => {
    const h = mountPlayer(3);
    act(() => {
      h.get().setSpeed(4);
      h.get().togglePlay();
    });

    flushTimers(274);
    expect(h.get().index).toBe(0);
    flushTimers(1);
    expect(h.get().index).toBe(1);

    h.unmount();
  });

  it('releases playback wakeups while hidden and resumes without catch-up', () => {
    const originalVisibility = Object.getOwnPropertyDescriptor(document, 'visibilityState');
    let visibility = 'visible';
    Object.defineProperty(document, 'visibilityState', {
      configurable: true,
      get: () => visibility,
    });
    const h = mountPlayer(5);
    try {
      act(() => h.get().togglePlay());
      expect(callbacks.size).toBe(1);

      visibility = 'hidden';
      act(() => document.dispatchEvent(new Event('visibilitychange')));
      expect(callbacks.size).toBe(0);
      flushTimers(FRAME_MS * 20);
      expect(h.get().index).toBe(0);

      visibility = 'visible';
      act(() => document.dispatchEvent(new Event('visibilitychange')));
      expect(callbacks.size).toBe(1);
      flushTimers(FRAME_MS - 1);
      expect(h.get().index).toBe(0);
      flushTimers(1);
      expect(h.get().index).toBe(1);
    } finally {
      h.unmount();
      if (originalVisibility) {
        Object.defineProperty(document, 'visibilityState', originalVisibility);
      } else {
        Reflect.deleteProperty(document, 'visibilityState');
      }
    }
    expect(callbacks.size).toBe(0);
    act(() => document.dispatchEvent(new Event('visibilitychange')));
    expect(callbacks.size).toBe(0);
  });

  it('limits loop catch-up after a long main-thread stall', () => {
    const h = mountPlayer(6);
    act(() => {
      h.get().setLoopStart(1);
      h.get().setLoopEnd(3);
      h.get().goTo(1);
    });
    act(() => h.get().togglePlay());

    flushTimers(FRAME_MS * 1001);
    expect(h.get().index).toBe(2);
    expect(h.get().isPlaying).toBe(true);

    h.unmount();
  });

  it('renders the last non-looping frame already paused', () => {
    const finalStates: boolean[] = [];
    const h = mountPlayer(2, 'short', (player) => {
      if (player.index === 1) finalStates.push(player.isPlaying);
    });
    act(() => h.get().togglePlay());
    flushTimers(FRAME_MS);
    expect(finalStates.length).toBeGreaterThan(0);
    expect(finalStates).not.toContain(true);
    h.unmount();
  });

  it('cleanup cancels the pending playback wakeup on unmount', () => {
    const h = mountPlayer(3);
    act(() => h.get().togglePlay());
    expect(callbacks.size).toBeGreaterThan(0);
    h.unmount();
    expect(callbacks.size).toBe(0);
  });

  it('A–B loop wraps when playing in reverse', () => {
    const h = mountPlayer(6);
    act(() => {
      h.get().setLoopStart(1);
      h.get().setLoopEnd(4);
      h.get().goTo(1);
      h.get().toggleReverse();
      h.get().togglePlay();
    });
    expect(h.get().reversed).toBe(true);
    flushTimers(FRAME_MS);
    // At loopStart while reversed → jump to loopEnd
    expect(h.get().index).toBe(4);
    h.unmount();
  });

  it('reverse A–B loop wraps at loopStart 0 instead of stopping', () => {
    const h = mountPlayer(6);
    act(() => {
      h.get().setLoopStart(0);
      h.get().setLoopEnd(3);
      h.get().goTo(3);
      h.get().toggleReverse();
    });
    act(() => h.get().togglePlay());
    expect(h.get().index).toBe(3);

    flushTimers(FRAME_MS * 3);
    expect(h.get().index).toBe(0);
    expect(h.get().isPlaying).toBe(true);

    flushTimers(FRAME_MS);
    expect(h.get().index).toBe(3);

    h.unmount();
  });

  it('honors an end-only loop when starting and wrapping reverse playback', () => {
    const h = mountPlayer(6);
    act(() => {
      h.get().setLoopEnd(2);
      h.get().goTo(5);
      h.get().toggleReverse();
    });
    act(() => h.get().togglePlay());
    expect(h.get().index).toBe(2);
    flushTimers(FRAME_MS * 2);
    expect(h.get().index).toBe(0);
    expect(h.get().isPlaying).toBe(true);
    flushTimers(FRAME_MS);
    expect(h.get().index).toBe(2);
    h.unmount();
  });

  it('resuming in reverse from frame 0 restarts at the last frame', () => {
    const h = mountPlayer(5);
    act(() => {
      h.get().toggleReverse();
      h.get().goTo(0);
    });
    act(() => h.get().togglePlay());
    expect(h.get().index).toBe(4);
    expect(h.get().isPlaying).toBe(true);

    flushTimers(FRAME_MS);
    expect(h.get().index).toBe(3);

    h.unmount();
  });

  it('a new sequenceKey rewinds even when the frame count matches', () => {
    const h = mountPlayer(4, ['a', 'b', 'c', 'd']);
    act(() => {
      h.get().goTo(2);
      h.get().toggleBreakpoint(1);
    });
    expect(h.get().index).toBe(2);
    expect(h.get().breakpoints.size).toBe(1);

    h.setSequence(4, ['w', 'x', 'y', 'z']);
    expect(h.get().index).toBe(0);
    expect(h.get().breakpoints.size).toBe(0);

    h.unmount();
  });

  it('never exposes an out-of-range frame when the sequence gets shorter', () => {
    const observed: number[] = [];
    const h = mountPlayer(6, 'first', ({ index, total }) => {
      if (total === 2) observed.push(index);
    });
    act(() => h.get().goTo(5));
    h.setSequence(2, 'next');
    expect(observed.length).toBeGreaterThan(0);
    expect(observed.every((index) => index >= 0 && index < 2)).toBe(true);
    expect(h.get().index).toBe(0);
    h.unmount();
  });

  it('isolates players and never annotates a nonexistent frame', () => {
    const a = mountPlayer(0);
    const b = mountPlayer(3);
    expect(a.get().bookmarks).not.toBe(b.get().bookmarks);
    expect(a.get().breakpoints).not.toBe(b.get().breakpoints);
    act(() => {
      a.get().setLoopStart(0);
      a.get().toggleBreakpoint(0);
      a.get().setBookmark(0, 'absent');
      b.get().setBookmark(0, 'keep');
      b.get().removeBookmark(NaN);
      b.get().toggleBreakpoint(NaN);
    });
    expect(a.get().loopStart).toBeNull();
    expect(a.get().breakpoints.size + a.get().bookmarks.size).toBe(0);
    expect(b.get().bookmarks.get(0)).toBe('keep');
    expect(b.get().breakpoints.size).toBe(0);
    a.unmount();
    b.unmount();
  });

  it('selects a single-frame loop without starting a phantom timer', () => {
    const h = mountPlayer(4);
    act(() => {
      h.get().setLoopStart(2);
      h.get().setLoopEnd(2);
    });
    act(() => h.get().togglePlay());
    expect(h.get().index).toBe(2);
    expect(h.get().isPlaying).toBe(false);
    h.unmount();
  });

  it('stops at the selected frame when an active loop collapses', () => {
    const h = mountPlayer(6);
    act(() => h.get().togglePlay());
    act(() => {
      h.get().setLoopStart(2);
      h.get().setLoopEnd(2);
    });
    expect(h.get().index).toBe(2);
    expect(h.get().isPlaying).toBe(false);
    expect(callbacks.size).toBe(0);
    h.unmount();
  });

  it('stops a running one-sided reverse loop that now holds one frame', () => {
    const h = mountPlayer(6);
    act(() => h.get().toggleReverse());
    act(() => h.get().togglePlay());
    act(() => h.get().setLoopEnd(0));
    expect(h.get().index).toBe(0);
    expect(h.get().isPlaying).toBe(false);
    expect(callbacks.size).toBe(0);
    h.unmount();
  });

  it('advances from a newly selected frame after a batched seek and resume', () => {
    const h = mountPlayer(8);
    act(() => h.get().togglePlay());
    flushTimers(FRAME_MS);
    act(() => {
      h.get().goTo(4);
      h.get().togglePlay();
    });
    expect(h.get().index).toBe(4);
    expect(h.get().isPlaying).toBe(true);
    flushTimers(FRAME_MS);
    expect(h.get().index).toBe(5);
    h.unmount();
  });

  it('empty total stays at index 0 and does not invent frames', () => {
    const h = mountPlayer(0);
    expect(h.get().total).toBe(0);
    expect(h.get().index).toBe(0);
    act(() => h.get().togglePlay());
    expect(h.get().isPlaying).toBe(false);
    h.unmount();
  });

  it('normalizes inverted loop bounds and wraps half-open loopStart in forward mode', () => {
    const h = mountPlayer(6);
    act(() => {
      h.get().setLoopStart(4);
      h.get().setLoopEnd(2);
    });
    expect(h.get().loopStart).toBe(2);
    expect(h.get().loopEnd).toBe(2);

    act(() => {
      h.get().clearLoop();
      h.get().setLoopStart(3);
      h.get().goTo(5);
    });
    act(() => {
      h.get().togglePlay();
    });
    expect(h.get().index).toBe(3);
    expect(h.get().isPlaying).toBe(true);
    flushTimers(FRAME_MS * 3);
    expect(h.get().index).toBe(3);
    expect(h.get().isPlaying).toBe(true);
    h.unmount();
  });

  it('computes next isPlaying and frame reset atomically across batched togglePlay calls', () => {
    const h = mountPlayer(4);
    act(() => {
      h.get().goTo(3);
    });
    act(() => {
      h.get().togglePlay();
      h.get().togglePlay();
    });
    expect(h.get().isPlaying).toBe(false);
    expect(h.get().index).toBe(0);
    act(() => {
      h.get().goTo(3);
      h.get().togglePlay();
    });
    expect(h.get().isPlaying).toBe(true);
    expect(h.get().index).toBe(0);
    h.unmount();
  });
});
