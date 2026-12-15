// @vitest-environment happy-dom

import { act, render, renderHook, type RenderHookResult } from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/store/dojo/dojoAudio', () => ({
  playDojoError: vi.fn(),
  playDojoSuccess: vi.fn(),
  playDojoTone: vi.fn(),
  playDojoMelody: vi.fn(),
}));

import { getDojoProgressStore } from '@/store/dojo/dojoProgress';
import {
  SPAN_GAME_ID,
  SpanGameProvider,
  useSpanGame,
  type SpanGameContextValue,
} from './SpanGameProvider';
import { cellValue, type SpanLevel } from './engine/span';
import { SpanBoard } from './ui/SpanBoard';
import { keyLegend } from './ui/IntroCard';
import { pressableShortcuts } from '@/surfaces/learning/dojo/ui/DojoControlDock';

/**
 * "abacc" is the shape the keys exist for: at dp[0][3] the two spans one
 * character shorter hold 1 and 3, so only one of h and j is legal there.
 */
const probe: SpanLevel = {
  id: 'iv-01',
  title: 'probe hall',
  objective: 'o',
  lesson: 'l',
  mode: 'lps',
  text: 'abacc',
  par: 10,
};

function setup(): RenderHookResult<SpanGameContextValue, unknown> {
  return renderHook(() => useSpanGame(), {
    wrapper: ({ children }: { children: ReactNode }) => (
      <SpanGameProvider levels={[probe]}>{children}</SpanGameProvider>
    ),
  });
}

function press(result: { current: SpanGameContextValue }, keys: string[]): void {
  for (const key of keys) {
    act(() => {
      result.current.handleKey(key);
    });
  }
}

/** The seven honest keys that walk "abacc" up to dp[0][3]. */
const UP_TO_THE_CHOICE = ['h', 'h', 'h', '=', '=', 'h', 'j'];

beforeEach(() => {
  history.replaceState(null, '', '/learn/dojo/interval-dp');
  localStorage.clear();
  // The progress store is a module-level singleton: clearing storage alone
  // would leave an earlier test's completed level in memory.
  getDojoProgressStore(SPAN_GAME_ID).write({ levels: {} });
});

describe('SpanGameProvider', () => {
  it('binds h to the span on the left and j to the span below', () => {
    const { result } = setup();
    press(result, UP_TO_THE_CHOICE);
    expect(result.current.cell).toEqual({ l: 0, r: 3 });
    expect(result.current.branches).toEqual({
      dropLeftEnd: { l: 1, r: 3 },
      dropRightEnd: { l: 0, r: 2 },
      inner: { l: 1, r: 2 },
    });
    expect(cellValue(result.current.state, 1, 3)).toBe(1);
    expect(cellValue(result.current.state, 0, 2)).toBe(3);

    press(result, ['h']);
    // h took dp[0][2], the longer of the two — the max is the player's call.
    expect(cellValue(result.current.state, 0, 3)).toBe(3);
    expect(result.current.actions).toBe(8);
    expect(result.current.error).toBe(false);
  });

  it('refuses the losing shorter span without writing anything, and teaches instead of answering', () => {
    const { result } = setup();
    press(result, UP_TO_THE_CHOICE);
    const before = result.current.state;

    press(result, ['j']);
    expect(result.current.state).toBe(before);
    expect(cellValue(result.current.state, 0, 3)).toBeNull();
    expect(result.current.cell).toEqual({ l: 0, r: 3 });
    // A refusal still costs an action, per the dojo rules.
    expect(result.current.actions).toBe(8);
    expect(result.current.error).toBe(true);
    expect(result.current.message).toContain('dp[1][3] holds 1');
    expect(result.current.message).toContain('dp[0][2] holds 3');
    // The message names the law, never the key — a refusal is not a free hint
    // that turns the hall into "press one key and correct on the buzzer".
    expect(result.current.message).not.toMatch(/press [hj=]/i);
  });

  it('no longer answers the old single mismatch key', () => {
    const { result } = setup();
    let handled = true;
    act(() => {
      handled = result.current.handleKey('x');
    });
    expect(handled).toBe(false);
    expect(result.current.actions).toBe(0);
    expect(result.current.state.at).toBe(0);
  });

  it('keeps the two end letters off the goal line and puts the keys on the board', () => {
    const { container } = render(
      <SpanGameProvider levels={[probe]}>
        <SpanBoard />
      </SpanGameProvider>,
    );
    // The goal line used to read dp[0][1] = “a” … “b”, which answered the only
    // question the hall asked. The letters live on the axes now.
    const goal = container.querySelector('.span-board__goal')!;
    expect(goal.textContent).toContain('dp[0][1]');
    expect(goal.textContent).not.toContain('“');

    // Each shorter span carries the key that stands on it, so the choice is
    // legible without the board saying which of the two wins.
    const picks = [...container.querySelectorAll('.span-board__pick')].map(
      (node) => node.textContent,
    );
    expect(picks.sort()).toEqual(['h', 'j']);
    expect(container.querySelector('[aria-label^="d p 0 0"]')?.textContent).toContain('h');
    expect(container.querySelector('[aria-label^="d p 1 1"]')?.textContent).toContain('j');
  });

  it('says which letters clash when the match key is pressed on differing ends', () => {
    const { result } = setup();
    press(result, ['=']);
    expect(result.current.error).toBe(true);
    expect(result.current.state.at).toBe(0);
    expect(result.current.message).toContain('“a” and “b”');
  });
});

describe('keyLegend', () => {
  it('describes the law of the hall on screen, not one universal wording', () => {
    // The legend used to say "take the better of the two shorter spans" on
    // every level, which is a max — false on every insert level, where the
    // rule is one insertion on top of the cheaper span.
    const lps = keyLegend('lps');
    const insert = keyLegend('insert');
    expect(lps).not.toEqual(insert);
    expect(lps.map(([key]) => key)).toEqual(insert.map(([key]) => key));

    const lpsHelp = lps.map(([, help]) => help).join(' ');
    expect(lpsHelp).toContain('add two');
    expect(lpsHelp).not.toContain('insert');

    const insertHelp = insert.map(([, help]) => help).join(' ');
    expect(insertHelp).toContain('nothing to insert');
    expect(insertHelp).toContain('costs no more');
    expect(insertHelp).not.toContain('add two');
  });

  it('gives every playable key a legend row and a controller cap', () => {
    const rows = keyLegend('lps');
    expect(new Set(rows.map(([key]) => key))).toEqual(new Set(['= or e', 'h', 'j', 'esc', '[ ]']));
    const caps = rows.flatMap(([key]) => pressableShortcuts(key).map((press) => press.key));
    expect(caps).toEqual(['=', 'e', 'h', 'j', 'Escape', '[', ']']);
  });
});
