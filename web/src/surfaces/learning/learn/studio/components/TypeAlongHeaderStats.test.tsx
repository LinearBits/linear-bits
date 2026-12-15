/**
 * @vitest-environment happy-dom
 */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, render } from '@testing-library/react';
import {
  dispatchKey,
  disposeSession,
  ensureSession,
  getSession,
  patchPrefs,
} from '@/store/typealong/typeAlongSession';
import { cleanLineStreak, TypeAlongHeaderStats } from './TypeAlongHeaderStats';

const ID = 'header-stats-test';

afterEach(() => {
  cleanup();
  disposeSession(ID);
  patchPrefs({ liveGraph: false });
  vi.useRealTimers();
});

describe('TypeAlongHeaderStats', () => {
  it('drives the live readout and the WPM sparkline from a single interval', async () => {
    vi.useFakeTimers({ toFake: ['setInterval', 'clearInterval', 'performance'] });
    patchPrefs({ liveGraph: true });
    ensureSession(
      ID,
      {
        reference: 'func add(a, b int) int {\n\treturn a + b\n}',
        lang: 'go',
        itemId: 'add',
        langIdx: 0,
        tags: undefined,
        timeLabel: undefined,
        spaceLabel: undefined,
        difficulty: undefined,
      },
      'continuous',
    );
    const { container } = render(<TypeAlongHeaderStats sessionId={ID} />);
    expect(vi.getTimerCount()).toBe(0);

    await act(async () => {
      dispatchKey(ID, 'f');
    });
    expect(getSession(ID)!.runAcc.startedAt).not.toBeNull();
    expect(vi.getTimerCount()).toBe(1);
    expect(container.querySelector('.tal-header-stats__spark')).toBeNull();

    // Samples land on the ticks at 800ms and 1600ms; two samples draw the curve.
    for (let tick = 0; tick < 4; tick++) act(() => vi.advanceTimersByTime(400));
    expect(container.querySelector('.tal-header-stats__spark polyline')).not.toBeNull();
    expect(vi.getTimerCount()).toBe(1);
  });
});

describe('cleanLineStreak', () => {
  const source = 'a = 1\nb = 2\n\nc = 3\nd = 4\ne';
  const lineStart = (n: number) => source.split('\n').slice(0, n).join('\n').length + (n ? 1 : 0);

  it('counts clean completed lines back from the caret, skipping blank lines', () => {
    expect(cleanLineStreak(source, source.length, {})).toBe(4);
  });

  it('stops at the nearest completed line holding a miss', () => {
    // A miss on "c = 3" (line 3): only "d = 4" is clean after it.
    expect(cleanLineStreak(source, source.length, { [lineStart(3) + 1]: 1 })).toBe(1);
  });

  it('ignores a miss on the newline itself and on the line being typed', () => {
    const newline = lineStart(1) - 1;
    const current = lineStart(5);
    expect(cleanLineStreak(source, source.length, { [newline]: 1, [current]: 2 })).toBe(4);
  });
});
