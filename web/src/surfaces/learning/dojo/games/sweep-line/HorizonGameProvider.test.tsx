// @vitest-environment happy-dom

import { act, renderHook } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/store/dojo/dojoAudio', () => ({
  playDojoError: vi.fn(),
  playDojoFanfare: vi.fn(),
  playDojoSuccess: vi.fn(),
  playDojoTone: vi.fn(),
}));

import { pressableShortcuts } from '@/surfaces/learning/dojo/ui/DojoControlDock';
import { HorizonGameProvider, useHorizonGame } from './HorizonGameProvider';
import type { HorizonLevel } from './engine/horizon';
import { KEY_LEGEND } from './ui/IntroCard';

const twoSpans: HorizonLevel = {
  id: 'sl-probe',
  title: 'probe coast',
  objective: 'o',
  lesson: 'l',
  mode: 'peak',
  spans: [
    { start: 0, end: 2 },
    { start: 1, end: 3 },
  ],
  par: 6,
};

beforeEach(() => {
  history.replaceState(null, '', '/learn/dojo/sweep-line');
  localStorage.clear();
});

describe('HorizonGameProvider', () => {
  it('tells a dead run to press r, a key the dialog leaves to the game', () => {
    const { result } = renderHook(() => useHorizonGame(), {
      wrapper: ({ children }: { children: ReactNode }) => (
        <HorizonGameProvider levels={[twoSpans]}>{children}</HorizonGameProvider>
      ),
    });
    for (const key of ['o', 'o', 'c', 'c']) {
      act(() => {
        result.current.handleKey(key);
      });
    }
    expect(result.current.missed).toBe(true);
    expect(result.current.message).toMatch(/press r and record/);
    act(() => {
      result.current.handleKey('o');
    });
    expect(result.current.message).toMatch(/press r to run it again/);
    expect(result.current.message).not.toMatch(/\besc\b/);

    // The page restarts on `r` only when no move claims it.
    expect(result.current.handleKey('r')).toBe(false);
    expect(KEY_LEGEND.some(([key]) => pressableShortcuts(key).some((p) => p.key === 'r'))).toBe(
      false,
    );
    act(() => result.current.resetLevel());
    expect(result.current.missed).toBe(false);
    expect(result.current.state.at).toBe(0);
  });
});
