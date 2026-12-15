// @vitest-environment happy-dom

import type { ComponentType, ReactNode } from 'react';
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('@/store/dojo/dojoAudio', () => ({
  playDojoError: vi.fn(),
  playDojoSuccess: vi.fn(),
  playDojoTone: vi.fn(),
  playDojoMelody: vi.fn(),
}));

interface ProbeGame {
  failAction: (message: string) => void;
}

const providers = import.meta.glob<Record<string, unknown>>('./*/*GameProvider.tsx', {
  eager: true,
});

/** A provider module's component and hooks, found by the suffix every game names them with. */
function exportsOf(path: string) {
  const module = providers[path]!;
  function pick<T>(suffix: string): T {
    const found = Object.entries(module).find(
      ([name, value]) => name.endsWith(suffix) && typeof value === 'function',
    );
    if (!found) throw new Error(`${path} exports no *${suffix}`);
    return found[1] as T;
  }
  return {
    Provider: pick<ComponentType<{ children: ReactNode }>>('GameProvider'),
    useGame: pick<() => ProbeGame>('Game'),
    useBoard: pick<() => object>('Board'),
  };
}

afterEach(() => {
  cleanup();
  localStorage.clear();
});

/**
 * Boards are memoized and read `useBoard()`, so a refused key costs them no
 * render only while every game's board view keeps its identity when just the
 * shell's action count, message and error move. A provider that builds an
 * object inline in its context value breaks that silently; this catches it.
 */
describe('dojo game board views', () => {
  it.each(Object.keys(providers).sort())('%s keeps its board view across a refused key', (path) => {
    const { Provider, useGame, useBoard } = exportsOf(path);
    const views: object[] = [];
    let game: ProbeGame | null = null;

    function Probe() {
      game = useGame();
      views.push(useBoard());
      return null;
    }

    render(
      <Provider>
        <Probe />
      </Provider>,
    );
    const settled = views[views.length - 1];
    const renders = views.length;

    act(() => game!.failAction('refused'));
    expect(views.length, 'the probe re-rendered').toBeGreaterThan(renders);
    expect(views[views.length - 1]).toBe(settled);
  });
});
