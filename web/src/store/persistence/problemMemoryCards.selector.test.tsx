/** @vitest-environment happy-dom */
import { act, cleanup, render } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { setSyncActive } from '@/store/persistence/sync/syncSession';
import {
  resetProblemMemoryCardsForTesting,
  useProblemMemoryCard,
  writePersonalProblemMemoryCard,
} from './problemMemoryCards';

describe('useProblemMemoryCard', () => {
  beforeEach(() => {
    setSyncActive(false);
    localStorage.clear();
    vi.stubGlobal('fetch', vi.fn());
    resetProblemMemoryCardsForTesting();
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it('re-renders a reader only when its own card changes', () => {
    let renders = 0;
    function Reader() {
      renders += 1;
      const card = useProblemMemoryCard('two-sum');
      return <span data-testid="memory-card-title">{card?.personal?.title ?? ''}</span>;
    }
    const { getByTestId } = render(<Reader />);
    expect(renders).toBe(1);

    act(() => {
      writePersonalProblemMemoryCard('three-sum', { title: 'Other', body: 'other body' }, 10);
    });
    expect(renders).toBe(1);

    act(() => {
      writePersonalProblemMemoryCard('two-sum', { title: 'Mine', body: 'my body' }, 20);
    });
    expect(renders).toBe(2);
    expect(getByTestId('memory-card-title').textContent).toBe('Mine');
  });
});
