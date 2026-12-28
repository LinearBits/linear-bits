/** @vitest-environment happy-dom */
import { readFileSync } from 'node:fs';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { AuthContext } from '@/platform/session/authContext';
import { lessonAnimationSpec } from '../lessonBookExtras';
import { ScribbleExplainerDialog } from './ScribbleExplainerDialog';
import { buildSpecExplainer } from './spec/buildSpecExplainer';
import type { SpecStep } from './spec/scribbleSpec';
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

const PROTOCOL_ANIMATION_STEP: SpecStep = {
  id: 'animate',
  label: 'One behavior, many',
  title: 'Many record types answer one call',
  tone: 'purple',
  body: [
    'A Protocol names a [[purple|behavior]] without naming a type. Here the behavior is **score**: any record that can answer it hands back a number.',
    'Watch one report function accept a Result, a Counter and a Candidate. The types differ, yet each answers the same call. A Note with no score breaks the contract: a type checker flags it, and at runtime the call fails.',
  ],
  note: 'Depend on the smallest behavior you need; new record types then plug in without touching the caller.',
  scene: {
    kind: 'graph',
    headline: 'report asks only for score',
    nodes: [
      { id: 'rep', x: 50, y: 12 },
      { id: 'Res', x: 14, y: 78 },
      { id: 'Note', x: 86, y: 78 },
    ],
    edges: [
      { from: 'rep', to: 'Res' },
      { from: 'rep', to: 'Note' },
    ],
    frames: [
      { hint: 'report needs one thing from its input: a score behavior that returns a number.' },
      { hint: 'A Result record (Ada, 9) has score, so report accepts it and reads 9.' },
    ],
  },
};

function renderSingleStepAnimation(onClose = vi.fn()) {
  const spec = lessonAnimationSpec(
    'python-micro-dataclass-protocol',
    'Dataclasses store records and protocols name behavior',
    PROTOCOL_ANIMATION_STEP,
  );
  render(
    <ScribbleExplainerDialog
      explainer={buildSpecExplainer(spec, { autoPlay: true })}
      onClose={onClose}
    />,
  );
  return {
    onClose,
    dialog: screen.getByRole('dialog', { name: 'Many record types answer one call' }),
  };
}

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
      screen.queryByText(/marks your next passing run on this problem as assisted/),
    ).toBeNull();
    await waitFor(() => expect(screen.getByText('return cap')).toBeTruthy());
    expect(pullProblemSolutions).toHaveBeenCalledWith(
      KNAPSACK.itemId,
      KNAPSACK.itemId,
      expect.any(AbortSignal),
    );
  });

  it('omits the redundant multi-step footer and counter on single-step lesson animations', () => {
    const { onClose, dialog } = renderSingleStepAnimation();
    expect(dialog.getAttribute('data-single-step')).toBe('true');
    expect(dialog.querySelector('.sx-dialog__foot')).toBeNull();
    expect(screen.queryByRole('navigation', { name: 'Steps' })).toBeNull();
    expect(dialog.querySelector('.sx-caption__count')).toBeNull();

    expect(document.activeElement).toBe(
      within(dialog).getByRole('button', { name: 'Close the doodle explainer' }),
    );
    expect(within(dialog).getByRole('button', { name: 'Next move' })).toBeTruthy();
    expect(within(dialog).getByRole('button', { name: /Stop/ })).toBeTruthy();
    expect(within(dialog).getByRole('complementary', { name: 'Remember' }).textContent).toContain(
      'Depend on the smallest behavior you need',
    );

    fireEvent.keyDown(document.activeElement ?? document.body, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);
  });

  it.each([
    [795, 486],
    [960, 486],
  ])(
    'keeps single-step and multi-step dialogs bounded, scrollable and compacted at %i × %i',
    (width, height) => {
      const { happyDOM } = window as unknown as import('happy-dom').Window;
      const original = { width: window.innerWidth, height: window.innerHeight };
      const style = document.createElement('style');
      style.textContent = readFileSync(import.meta.dirname + '/scribble-explainer.css', 'utf8');
      try {
        happyDOM.setViewport({ width, height });
        document.head.append(style);

        const single = renderSingleStepAnimation();
        const scrim = screen.getByTestId('scribble-explainer-dialog');
        const shell = single.dialog.parentElement!;
        const body = single.dialog.querySelector<HTMLElement>('.sx-dialog__body')!;
        const tape = single.dialog.querySelector<HTMLElement>('.sx-dialog__tape')!;
        const scene = single.dialog.querySelector<SVGElement>('.sx-scene')!;
        const note = single.dialog.querySelector<HTMLElement>('.sx-note')!;

        expect(getComputedStyle(scrim).gridTemplateRows).toBe('minmax(0, 1fr)');
        expect(getComputedStyle(scrim).gridTemplateColumns).toBe('minmax(0, 1fr)');
        expect(getComputedStyle(shell).minHeight).toMatch(/^0(?:px)?$/);
        expect(getComputedStyle(shell).maxHeight).toBe('min(896px, 100%)');
        expect(getComputedStyle(single.dialog).height).toBe('100%');
        expect(getComputedStyle(single.dialog).maxHeight).toBe('100%');
        expect(getComputedStyle(body).overflowY).toBe('auto');
        expect(getComputedStyle(body).overflowX).toBe('hidden');
        expect(getComputedStyle(body).minHeight).toMatch(/^0(?:px)?$/);
        expect(getComputedStyle(tape).display).toBe('none');
        expect(getComputedStyle(scene).maxHeight).toBe(
          width <= 860 ? 'min(288px, 42dvh)' : 'calc(100dvh - 120px)',
        );
        expect(parseFloat(getComputedStyle(note).paddingTop)).toBeCloseTo(10.4, 1);

        cleanup();

        const multi = renderDialog();
        const multiBody = multi.dialog.querySelector<HTMLElement>('.sx-dialog__body')!;
        const multiFoot = multi.dialog.querySelector<HTMLElement>('.sx-dialog__foot')!;
        const multiScene = multi.dialog.querySelector<SVGElement>('.sx-scene')!;
        const nextBtn = within(multiFoot).getByRole('button', { name: 'Next →' });
        expect(getComputedStyle(multiBody).overflowY).toBe('auto');
        expect(getComputedStyle(multiBody).overflowX).toBe('hidden');
        expect(getComputedStyle(multiScene).maxHeight).toBe(
          width <= 860 ? 'min(288px, 42dvh)' : 'calc(100dvh - 176px)',
        );
        expect(parseFloat(getComputedStyle(nextBtn).minHeight)).toBeCloseTo(32.8, 1);
      } finally {
        style.remove();
        happyDOM.setViewport(original);
      }
    },
  );

  it('preserves full-height desktop proportions at 1280 × 800', () => {
    const { happyDOM } = window as unknown as import('happy-dom').Window;
    const original = { width: window.innerWidth, height: window.innerHeight };
    const style = document.createElement('style');
    style.textContent = readFileSync(import.meta.dirname + '/scribble-explainer.css', 'utf8');
    try {
      happyDOM.setViewport({ width: 1280, height: 800 });
      document.head.append(style);

      const { dialog } = renderSingleStepAnimation();
      const tape = dialog.querySelector<HTMLElement>('.sx-dialog__tape')!;
      const note = dialog.querySelector<HTMLElement>('.sx-note')!;
      expect(getComputedStyle(tape).display).not.toBe('none');
      expect(parseFloat(getComputedStyle(note).paddingTop)).toBeCloseTo(15.2, 1);
    } finally {
      style.remove();
      happyDOM.setViewport(original);
    }
  });
});
