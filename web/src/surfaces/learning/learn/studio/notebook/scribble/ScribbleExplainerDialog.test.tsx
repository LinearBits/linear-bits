/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { AuthContext } from '@/platform/session/authContext';
import { ScribbleExplainerDialog } from './ScribbleExplainerDialog';
import { buildSpecExplainer } from './spec/buildSpecExplainer';
import KNAPSACK from './specs/dynamic-programming/imp-63-0-1-knapsack';
import TWO_SUM_SORTED from './specs/arrays/two-sum-sorted';
import PER_INDEX from './specs/arrays/two-sum-sorted/per-index-complement-search';

const pullProblemSolutions = vi.hoisted(() => vi.fn());
vi.mock('@/platform/api/contentApi', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@/platform/api/contentApi')>();
  return {
    ...actual,
    pullProblemSolutions,
  };
});

function renderDialog() {
  const onClose = vi.fn();
  render(<ScribbleExplainerDialog explainer={buildSpecExplainer(KNAPSACK)} onClose={onClose} />);
  return { onClose, dialog: screen.getByRole('dialog', { name: 'How 0/1 Knapsack works' }) };
}

const heading = () => screen.getByRole('heading', { level: 3 }).textContent;

describe('ScribbleExplainerDialog', () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
  });

  it('pages through the steps with the buttons, the arrow keys, and the trail', () => {
    const { dialog } = renderDialog();
    expect(heading()).toBe('Meet the backpack');
    expect(screen.getByRole('button', { name: '← Back' })).toHaveProperty('disabled', true);

    fireEvent.click(screen.getByRole('button', { name: 'Next →' }));
    expect(heading()).toBe('Take it or leave it');

    fireEvent.keyDown(dialog, { key: 'ArrowRight' });
    expect(heading()).toBe('The greedy trap');
    fireEvent.keyDown(dialog, { key: 'ArrowLeft' });
    expect(heading()).toBe('Take it or leave it');

    const trail = screen.getByRole('navigation', { name: 'Steps' });
    fireEvent.click(within(trail).getByRole('button', { name: 'Step 8: Why count down' }));
    expect(heading()).toBe('Why count down?');
    expect(
      within(trail)
        .getByRole('button', { name: 'Step 8: Why count down' })
        .getAttribute('aria-current'),
    ).toBe('step');

    fireEvent.keyDown(dialog, { key: 'End' });
    expect(heading()).toBe('From doodles to Go');
    fireEvent.click(screen.getByRole('button', { name: 'Start over ↺' }));
    expect(heading()).toBe('Meet the backpack');
  });

  it("plays a step's moves forward and back", () => {
    renderDialog();
    const trail = screen.getByRole('navigation', { name: 'Steps' });
    fireEvent.click(within(trail).getByRole('button', { name: 'Step 7: Snacks' }));
    expect(heading()).toBe('Item 2: the snacks');

    const back = screen.getByRole('button', { name: 'Previous move' });
    const next = screen.getByRole('button', { name: 'Next move' });
    expect(back).toHaveProperty('disabled', true);
    fireEvent.click(next);
    expect(back).toHaveProperty('disabled', false);
    fireEvent.click(back);
    expect(back).toHaveProperty('disabled', true);
  });

  it('closes on Escape and from the close button', () => {
    const { onClose } = renderDialog();
    fireEvent.click(screen.getByRole('button', { name: 'Close the doodle explainer' }));
    expect(onClose).toHaveBeenCalledTimes(1);
    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(2);
  });

  it('offers every way to solve it and starts a picked one from step 1', () => {
    const methods = [
      { label: 'Opposing two pointers' },
      { approachId: 'per-index-complement-search', label: 'Per-index complement search' },
    ];
    const onMethod = vi.fn();
    const reference = buildSpecExplainer(TWO_SUM_SORTED);
    const { rerender } = render(
      <ScribbleExplainerDialog
        explainer={reference}
        methods={methods}
        onMethod={onMethod}
        onClose={() => {}}
      />,
    );
    const ways = screen.getByRole('group', { name: 'Ways to solve it' });
    const [main, other] = within(ways).getAllByRole('button');
    expect(main?.getAttribute('aria-pressed')).toBe('true');
    fireEvent.click(main!);
    expect(onMethod).not.toHaveBeenCalled();
    fireEvent.click(other!);
    expect(onMethod).toHaveBeenCalledWith('per-index-complement-search');

    fireEvent.click(screen.getByRole('button', { name: 'Next →' }));
    fireEvent.click(screen.getByRole('button', { name: 'Next →' }));
    rerender(
      <ScribbleExplainerDialog
        explainer={buildSpecExplainer(PER_INDEX)}
        methods={methods}
        onMethod={onMethod}
        onClose={() => {}}
      />,
    );
    expect(screen.getByRole('dialog', { name: PER_INDEX.title })).toBeTruthy();
    expect(heading()).toBe(PER_INDEX.steps[0]!.title);
    expect(
      within(screen.getByRole('group', { name: 'Ways to solve it' }))
        .getAllByRole('button')[1]
        ?.getAttribute('aria-pressed'),
    ).toBe('true');
  });

  it('shows no picker for a problem with one way to solve it', () => {
    renderDialog();
    expect(screen.queryByRole('group', { name: 'Ways to solve it' })).toBeNull();
  });

  it('gates redacted code steps behind consent before fetching /solutions for signed-in learners', async () => {
    pullProblemSolutions.mockReset().mockResolvedValue({
      ok: true,
      status: 200,
      data: {
        problemId: KNAPSACK.itemId,
        solutions: [
          {
            language: 'go',
            file: 'solution.go',
            code: 'func knapsack(cap int) int {\n  return cap\n}',
            isPrimary: true,
          },
        ],
        recorded: true,
      },
    });
    const redacted = {
      ...KNAPSACK,
      steps: KNAPSACK.steps.map((step) =>
        step.scene.kind === 'code' ? { ...step, scene: { ...step.scene, code: '' } } : step,
      ),
    };
    const authValue = {
      userId: 'learner-1',
      isAnonymous: false,
      loading: false,
    } as never;
    const { container } = render(
      <AuthContext.Provider value={authValue}>
        <ScribbleExplainerDialog explainer={buildSpecExplainer(redacted)} onClose={() => {}} />
      </AuthContext.Provider>,
    );
    expect(container.textContent).not.toContain('return cap');
    fireEvent.keyDown(screen.getByRole('dialog'), { key: 'End' });
    expect(
      screen.getByText(/marks your next passing run on this problem as assisted/),
    ).toBeTruthy();
    expect(pullProblemSolutions).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Show reference' }));
    await waitFor(() => expect(screen.getByText('return cap')).toBeTruthy());
    expect(pullProblemSolutions).toHaveBeenCalledWith(
      KNAPSACK.itemId,
      KNAPSACK.itemId,
      expect.any(AbortSignal),
    );
  });
});
