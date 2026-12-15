// @vitest-environment happy-dom
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import { RunPuzzleStage } from './RunPuzzleStage';

const practiceBlocked = vi.hoisted(() => ({ current: false }));
const blocksCrash = vi.hoisted(() => ({ current: false }));
// What the code studio hands this stage. `sourceState` mirrors the provider's
// answer for the practice source: it is only ever not 'ready' under `keepPage`.
const studio = vi.hoisted(() => ({
  reference: 'func solve() {}',
  pieces: [{ id: 'p1', text: 'func solve() {}' }] as Array<{ id: string; text: string }> | null,
  sourceState: 'ready' as 'ready' | 'loading' | 'failed',
  retrySource: vi.fn(),
}));
vi.mock('@/surfaces/learning/learn/premium/CatalogItemGate', async (importOriginal) => {
  const actual =
    await importOriginal<typeof import('@/surfaces/learning/learn/premium/CatalogItemGate')>();
  return { ...actual, useIsPracticeBlocked: () => () => practiceBlocked.current };
});
vi.mock('@/surfaces/learning/learn/premium/PracticeLockedNotice', () => ({
  PracticeLockedNotice: ({ drill }: { drill?: string }) => (
    <div data-testid="practice-locked-notice">{drill} is locked</div>
  ),
}));

// The drills themselves are heavy shared components (dnd-kit and its
// stylesheets); this stage only owns whether they mount at all.
vi.mock('@/surfaces/learning/learn/studio/components/assemble/shared', () => ({
  BlocksMode: () => {
    if (blocksCrash.current) throw new Error('blocks drill crashed');
    return <div data-testid="blocks-mode" />;
  },
  BlanksMode: () => <div data-testid="blanks-mode" />,
}));
vi.mock('@/surfaces/learning/learn/studio/components/assemble/RushMode', () => ({
  RushMode: () => <div data-testid="rush-mode" />,
}));
vi.mock('@linearbits/code-puzzle/ReassemblePane', () => ({
  ReassemblePane: () => <div data-testid="reassemble-pane" />,
}));
vi.mock('@/surfaces/learning/learn/studio/components/assemble/assembleModeContext', () => ({
  useAssembleMode: () => ({
    mode: 'blocks',
    setMode: vi.fn(),
    solved: false,
    markSolved: vi.fn(),
  }),
}));
vi.mock('@/surfaces/learning/learn/studio/hooks/useCodeStudio', () => ({
  useCodeStudioContent: () => ({
    active: 0,
    code: { lang: 'go' },
    reference: studio.reference,
    sourceState: studio.sourceState,
    retrySource: studio.retrySource,
  }),
  useCodeStudioPhase: () => ({ pieces: studio.pieces, reassembleKey: 1 }),
}));
vi.mock('@/surfaces/collaboration/canvas', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/surfaces/collaboration/canvas')>();
  return { ...actual, useCanvasStatic: () => ({ item: { id: 'two-sum' } }) };
});

describe('RunPuzzleStage practice gate', () => {
  beforeEach(() => {
    practiceBlocked.current = false;
    studio.reference = 'func solve() {}';
    studio.pieces = [{ id: 'p1', text: 'func solve() {}' }];
    studio.sourceState = 'ready';
    studio.retrySource.mockReset();
  });

  it('recovers from a crashed drill when the learner picks another one', () => {
    const consoleError = vi.spyOn(console, 'error').mockImplementation(() => {});
    blocksCrash.current = true;
    const view = render(<RunPuzzleStage drill="blocks" setDrill={vi.fn()} />);
    expect(screen.getByText('This puzzle hit a snag')).toBeTruthy();

    view.rerender(<RunPuzzleStage drill="blanks" setDrill={vi.fn()} />);
    expect(screen.queryByText('This puzzle hit a snag')).toBeNull();
    expect(screen.getByTestId('blanks-mode')).toBeTruthy();
    blocksCrash.current = false;
    consoleError.mockRestore();
  });

  it('runs the drills for a viewer who may practise', () => {
    render(<RunPuzzleStage drill="blocks" setDrill={vi.fn()} />);

    expect(screen.getByTestId('blocks-mode')).toBeTruthy();
    expect(screen.getByTestId('rush-mode')).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Blocks drill' })).toBeTruthy();
    expect(screen.getByRole('region', { name: 'Rush drill' })).toBeTruthy();
    expect(screen.queryByTestId('practice-locked-notice')).toBeNull();
  });

  it('keeps the three drills in one strip and moves with the arrow keys', () => {
    const setDrill = vi.fn();
    render(<RunPuzzleStage drill="blocks" setDrill={setDrill} />);

    expect(screen.getByRole('tab', { name: /Blocks · Rush/ }).getAttribute('aria-selected')).toBe(
      'true',
    );
    expect(screen.getByRole('tab', { name: /Fill blanks/ })).toBeTruthy();
    expect(screen.getByRole('tab', { name: /Structure/ })).toBeTruthy();
    expect(screen.getByText('Drag blocks into source order, then beat the clock')).toBeTruthy();

    fireEvent.click(screen.getByRole('tab', { name: /Fill blanks/ }));
    expect(setDrill).toHaveBeenCalledWith('blanks');

    fireEvent.keyDown(screen.getByRole('tab', { name: /Blocks · Rush/ }), { key: 'ArrowRight' });
    expect(setDrill).toHaveBeenCalledWith('blanks');
  });

  it('replaces the whole drill pane with the notice when practice is withheld', () => {
    practiceBlocked.current = true;
    render(<RunPuzzleStage drill="blocks" setDrill={vi.fn()} />);

    expect(screen.queryByTestId('blocks-mode')).toBeNull();
    expect(screen.queryByRole('tablist', { name: 'Assemble drill' })).toBeNull();
    // Not an empty box: the pane says what is withheld and how to clear it.
    expect(screen.getByTestId('practice-locked-notice')).toBeTruthy();
  });

  // Under `keepPage` the stage mounts before the practice source has arrived, so
  // an empty reference is not yet a problem with nothing to assemble.
  describe('while the practice source is not there', () => {
    beforeEach(() => {
      studio.reference = '';
      studio.pieces = null;
    });

    it('says the source is loading rather than that there is nothing to assemble', () => {
      studio.sourceState = 'loading';
      render(<RunPuzzleStage drill="blocks" setDrill={vi.fn()} />);

      expect(screen.getByText(/Preparing practice/)).toBeTruthy();
      expect(screen.queryByText('Nothing to assemble')).toBeNull();
    });

    it('offers Try again when the source failed to load', () => {
      studio.sourceState = 'failed';
      render(<RunPuzzleStage drill="blocks" setDrill={vi.fn()} />);

      expect(screen.getByText(/Practice code couldn’t load/)).toBeTruthy();
      expect(screen.queryByText('Nothing to assemble')).toBeNull();
      fireEvent.click(screen.getByRole('button', { name: /try again/i }));
      expect(studio.retrySource).toHaveBeenCalledTimes(1);
    });

    it('still says there is nothing to assemble once a ready source has no pieces', () => {
      render(<RunPuzzleStage drill="blocks" setDrill={vi.fn()} />);

      expect(screen.getByText('Nothing to assemble')).toBeTruthy();
      expect(screen.queryByText(/Preparing practice/)).toBeNull();
      expect(screen.queryByRole('button', { name: /try again/i })).toBeNull();
    });
  });
});
