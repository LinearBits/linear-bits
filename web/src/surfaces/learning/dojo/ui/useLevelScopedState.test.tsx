// @vitest-environment happy-dom

import { act, render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { useLevelScopedState } from './useLevelScopedState';

type Seen = { levelId: string; built: string; cursor: number };

function harness() {
  const seen: Seen[] = [];
  let setCursor!: (next: number | ((prev: number) => number)) => void;
  function Board(props: Seen) {
    seen.push(props);
    return null;
  }
  function Provider({ levelId }: { levelId: string }) {
    const [built] = useLevelScopedState(levelId, () => `state for ${levelId}`);
    const [cursor, set] = useLevelScopedState(levelId, () => 0);
    setCursor = set;
    return <Board levelId={levelId} built={built} cursor={cursor} />;
  }
  return {
    seen,
    Provider,
    setCursor: (next: number | ((prev: number) => number)) => setCursor(next),
  };
}

describe('useLevelScopedState', () => {
  it('never lets a child render one level with state built for another', () => {
    const { seen, Provider, setCursor } = harness();
    const { rerender } = render(<Provider levelId="a" />);
    act(() => setCursor(4));
    expect(seen.at(-1)).toEqual({ levelId: 'a', built: 'state for a', cursor: 4 });

    rerender(<Provider levelId="b" />);
    expect(seen.at(-1)).toEqual({ levelId: 'b', built: 'state for b', cursor: 0 });
    expect(seen.filter((frame) => frame.built !== `state for ${frame.levelId}`)).toEqual([]);
  });

  it('applies functional updates to the current level', () => {
    const { seen, Provider, setCursor } = harness();
    const { rerender } = render(<Provider levelId="a" />);
    rerender(<Provider levelId="b" />);
    act(() => setCursor((prev) => prev + 2));
    act(() => setCursor((prev) => prev + 1));
    expect(seen.at(-1)).toEqual({ levelId: 'b', built: 'state for b', cursor: 3 });
  });
});
