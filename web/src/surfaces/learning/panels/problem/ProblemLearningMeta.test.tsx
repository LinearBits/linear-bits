/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { PracticeAccessContext } from '@/surfaces/learning/learn/premium/practiceAccess';
import { CodeStudioContentContext } from '@/surfaces/learning/learn/studio/hooks/codeStudioContextStore';
import { patternRefsForItem, ProblemLearningMeta } from './ProblemLearningMeta';

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => null,
}));

vi.mock('@/surfaces/learning/learn/studio/components/typealong/TypeAlongSnippet', () => ({
  TypeAlongSnippet: ({ code }: { code: string }) => <pre>{code}</pre>,
}));

// PatternLessonPanelBody statically imports `@/surfaces/collaboration/canvas` (xyflow, collab,
// CodeMirror). Under `vitest --changed` that graph starves the lazy import.
vi.mock('@/surfaces/collaboration/canvas', async () => {
  const { createContext } = await import('react');
  return {
    CanvasStaticContext: createContext(null),
    EmptyState: ({ title, hint }: { title: string; hint?: string }) => (
      <div>
        <p>{title}</p>
        {hint ? <p>{hint}</p> : null}
      </div>
    ),
    useCanvasActionsOptional: () => null,
  };
});

// Vitest transforms the lazy body's module graph on first import, which can
// take longer than the 1s default on a cold run. The test timeout must exceed
// findBy's wait or the first (cold) case fails while the query is still pending.
const LAZY_WAIT = { timeout: 15_000 };
const LAZY_TEST_TIMEOUT = 20_000;

describe('ProblemLearningMeta pattern popover', () => {
  afterEach(() => {
    cleanup();
    vi.useRealTimers();
    // Memory scenes and quizzes open through the query; none may carry over.
    window.history.replaceState(null, '', '/');
  });

  it('closes learning dialogs when another problem replaces the current one', () => {
    const meta = (itemId: string, time: string) => (
      <ProblemLearningMeta
        itemId={itemId}
        patterns={[]}
        difficulty={undefined}
        time={time}
        space={undefined}
        onPatternClick={null}
        activePatternId={null}
      />
    );
    const view = render(meta('two-sum', 'O(n)'));
    fireEvent.click(screen.getByRole('button', { name: 'Time O(n)' }));
    expect(screen.getByRole('dialog', { name: 'Time complexity' })).toBeTruthy();

    view.rerender(meta('binary-search', 'O(log n)'));
    expect(screen.queryByRole('dialog', { name: 'Time complexity' })).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Time O(log n)' }));
    expect(screen.getByRole('dialog', { name: 'Time complexity' }).textContent).toContain(
      'O(log n)',
    );
  });

  it('connects the sorted Two Sum approach to the two-pointers lesson', () => {
    expect(patternRefsForItem({ tags: [] }, 'Opposing two pointers')).toEqual([
      { id: 'two-pointers', label: 'Opposing two pointers' },
    ]);
  });

  // The lesson body is a lazy chunk (it carries CodeMirror and the generated
  // runner-variant table), so assertions on its content await the import.
  it(
    'shows the pattern lesson in a hover popover',
    async () => {
      render(
        <ProblemLearningMeta
          patterns={[{ id: 'two-pointers', label: 'Two pointers' }]}
          difficulty="Easy"
          time="O(n)"
          space="O(1)"
          onPatternClick={null}
          activePatternId={null}
        />,
      );

      expect(screen.getByRole('button', { name: 'Two pointers' })).toBeTruthy();
      expect(screen.queryByRole('dialog', { name: 'Two pointers' })).toBeNull();
      expect(screen.queryByText('Two Pointers')).toBeNull();

      fireEvent.mouseEnter(screen.getByRole('button', { name: 'Two pointers' }).parentElement!);

      const dialog = screen.getByRole('dialog', { name: 'Two pointers' });
      expect(dialog).toBeTruthy();
      expect(document.activeElement).not.toBe(dialog);
      expect(await screen.findByText('Two Pointers', undefined, LAZY_WAIT)).toBeTruthy();
      expect(dialog.querySelector('.pattern-focus--inline')).toBeTruthy();
      expect(
        screen.getByText(
          'Move one or two indexes in a monotone relationship to avoid repeated work.',
        ),
      ).toBeTruthy();
      expect(screen.getByText('O(n) time, O(1) space (plus output).')).toBeTruthy();
    },
    LAZY_TEST_TIMEOUT,
  );

  it('uses the authored problem approach when the pattern has no general lesson', () => {
    render(
      <ProblemLearningMeta
        patterns={[{ id: 'opposing-two-pointers', label: 'Opposing two pointers' }]}
        referenceApproach={{
          insight: 'Sorted order proves which pointer can move.',
          steps: 'Start at both ends; move the pointer that changes the sum toward the target.',
        }}
        difficulty={undefined}
        time={undefined}
        space={undefined}
        onPatternClick={null}
        activePatternId={null}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Opposing two pointers' }));

    const dialog = screen.getByRole('dialog', { name: 'Opposing two pointers' });
    expect(dialog.textContent).toContain('Reference approach');
    expect(dialog.textContent).toContain('Sorted order proves which pointer can move.');
    expect(dialog.textContent).toContain('Start at both ends');
  });

  it("shows the reference approach without the brief's inline markdown", () => {
    render(
      <ProblemLearningMeta
        patterns={[{ id: 'tree-dfs', label: 'Tree DFS' }]}
        referenceApproach={{
          insight: 'Preorder keeps the shape.',
          steps: '**Serialize**: preorder DFS; **Deserialize**: rebuild in the same order.',
        }}
        difficulty={undefined}
        time={undefined}
        space={undefined}
        onPatternClick={null}
        activePatternId={null}
      />,
    );
    fireEvent.click(screen.getByRole('button', { name: 'Tree DFS' }));
    const dialog = screen.getByRole('dialog', { name: 'Tree DFS' });
    // The popover printed "**Serialize**:" with its asterisks.
    expect(dialog.textContent).toContain('Serialize: preorder DFS; Deserialize: rebuild');
    expect(dialog.textContent).not.toContain('**');
  });

  it('shows an unexpanded pattern as a label when no explanation exists', () => {
    render(
      <ProblemLearningMeta
        patterns={[{ id: 'unmapped-pattern', label: 'Unmapped pattern' }]}
        difficulty={undefined}
        time={undefined}
        space={undefined}
        onPatternClick={null}
        activePatternId={null}
      />,
    );

    expect(screen.getByText('Unmapped pattern')).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Unmapped pattern' })).toBeNull();
    expect(screen.queryByRole('dialog', { name: 'Unmapped pattern' })).toBeNull();
  });

  it('starts on an available lesson when another active pattern has no details', () => {
    render(
      <ProblemLearningMeta
        patterns={[
          { id: 'unmapped-pattern', label: 'Unmapped pattern' },
          { id: 'two-pointers', label: 'Two pointers' },
        ]}
        difficulty={undefined}
        time={undefined}
        space={undefined}
        onPatternClick={null}
        activePatternId="unmapped-pattern"
      />,
    );

    expect(screen.getByRole('dialog', { name: 'Two pointers' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Unmapped pattern' }).hasAttribute('disabled')).toBe(
      true,
    );
  });

  it(
    'pins the lesson popover while its memory scene is open',
    async () => {
      render(
        <ProblemLearningMeta
          patterns={[{ id: 'two-pointers', label: 'Two pointers' }]}
          difficulty="Easy"
          time="O(n)"
          space="O(1)"
          onPatternClick={null}
          activePatternId={null}
        />,
      );

      const chip = screen.getByRole('button', { name: 'Two pointers' });
      fireEvent.mouseEnter(chip.parentElement!);
      const popover = screen.getByRole('dialog', { name: 'Two pointers' });
      // Resolve the lazy body before freezing the clock — a dynamic import cannot
      // settle under fake timers.
      const memoryButton = await screen.findByRole(
        'button',
        { name: 'Open memory scene for Two Pointers' },
        LAZY_WAIT,
      );
      vi.useFakeTimers();

      fireEvent.pointerDown(memoryButton);
      fireEvent.click(memoryButton);
      fireEvent.mouseLeave(popover);
      vi.advanceTimersByTime(200);

      expect(screen.getByRole('dialog', { name: 'Two pointers' })).toBeTruthy();
      expect(screen.getByRole('dialog', { name: 'Meet in the Middle' })).toBeTruthy();
      vi.useRealTimers();
    },
    LAZY_TEST_TIMEOUT,
  );

  it('shows the complexity popover on time chip hover', () => {
    render(
      <ProblemLearningMeta
        patterns={[]}
        difficulty={undefined}
        time="O(n)"
        space={undefined}
        onPatternClick={null}
        activePatternId={null}
      />,
    );

    expect(screen.getByRole('button', { name: 'Time O(n)' })).toBeTruthy();
    expect(screen.getByText('O(n)')).toBeTruthy();
    expect(screen.queryByRole('dialog', { name: 'Time complexity' })).toBeNull();

    fireEvent.mouseEnter(screen.getByRole('button', { name: 'Time O(n)' }).parentElement!);

    const dialog = screen.getByRole('dialog', { name: 'Time complexity' });
    expect(dialog).toBeTruthy();
    expect(screen.getByText(/one pass over input/i)).toBeTruthy();
    expect(screen.getByText('Time bound: O(n).')).toBeTruthy();
    expect(dialog.querySelector('.problem-learning-meta__complexity-chart')).toBeTruthy();
  });

  it('shows the difficulty popover on diff chip hover', () => {
    render(
      <ProblemLearningMeta
        patterns={[]}
        difficulty="Medium"
        time={undefined}
        space={undefined}
        onPatternClick={null}
        activePatternId={null}
      />,
    );

    expect(screen.getByRole('button', { name: 'Difficulty Medium' })).toBeTruthy();
    expect(screen.getByText('Medium')).toBeTruthy();
    expect(
      screen.getByRole('button', { name: 'Difficulty Medium' }).parentElement?.className,
    ).toContain('problem-learning-meta__difficulty-wrap');
    expect(
      screen.getByRole('button', { name: 'Difficulty Medium' }).getAttribute('data-tone'),
    ).toBe('warning');
    expect(screen.queryByRole('dialog', { name: 'Difficulty' })).toBeNull();

    fireEvent.mouseEnter(screen.getByRole('button', { name: 'Difficulty Medium' }).parentElement!);

    const dialog = screen.getByRole('dialog', { name: 'Difficulty' });
    expect(dialog).toBeTruthy();
    expect(screen.getByText(/combines ideas/i)).toBeTruthy();
    expect(screen.getByText(/typical interview depth/i)).toBeTruthy();
    expect(dialog.querySelector('.problem-learning-meta__difficulty-chart')).toBeTruthy();
  });

  it('keeps an information dialog open after a click and closes it on Escape', () => {
    render(
      <ProblemLearningMeta
        patterns={[]}
        difficulty="Medium"
        time="O(n)"
        space={undefined}
        onPatternClick={null}
        activePatternId={null}
      />,
    );

    const chip = screen.getByRole('button', { name: 'Time O(n)' });
    fireEvent.click(chip);
    const dialog = screen.getByRole('dialog', { name: 'Time complexity' });
    expect(document.activeElement).toBe(dialog);
    vi.useFakeTimers();
    fireEvent.mouseLeave(chip.parentElement!);
    act(() => vi.advanceTimersByTime(200));
    expect(screen.getByRole('dialog', { name: 'Time complexity' })).toBeTruthy();

    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Time complexity' })).toBeNull();
    expect(document.activeElement).toBe(chip);
    expect(screen.getByRole('button', { name: 'Difficulty Medium' })).toBeTruthy();
  });

  it('dismisses a pinned pattern dialog with Escape without reopening it on focus restore', () => {
    render(
      <ProblemLearningMeta
        patterns={[{ id: 'two-pointers', label: 'Two pointers' }]}
        difficulty={undefined}
        time={undefined}
        space={undefined}
        onPatternClick={null}
        activePatternId={null}
      />,
    );

    const chip = screen.getByRole('button', { name: 'Two pointers' });
    fireEvent.click(chip);
    const dialog = screen.getByRole('dialog', { name: 'Two pointers' });
    expect(document.activeElement).toBe(dialog);
    fireEvent.keyDown(dialog, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Two pointers' })).toBeNull();
    expect(document.activeElement).toBe(chip);
  });

  it(
    'switches the previewed lesson from the multi-pattern picker',
    async () => {
      const onPatternClick = vi.fn();
      render(
        <ProblemLearningMeta
          patterns={[
            { id: 'bfs', label: 'Breadth-first search' },
            { id: 'two-pointers', label: 'Two pointers' },
          ]}
          difficulty={undefined}
          time={undefined}
          space={undefined}
          onPatternClick={onPatternClick}
          activePatternId={null}
        />,
      );

      fireEvent.click(screen.getByRole('button', { name: 'Breadth-first search' }));
      expect(await screen.findByText('Breadth-First Search', undefined, LAZY_WAIT)).toBeTruthy();

      fireEvent.click(screen.getByRole('button', { name: 'Two pointers' }));

      expect(onPatternClick).toHaveBeenCalledWith('two-pointers');
      expect(await screen.findByText('Two Pointers', undefined, LAZY_WAIT)).toBeTruthy();
    },
    LAZY_TEST_TIMEOUT,
  );

  it(
    'disables pattern references that have no lesson instead of opening a blank panel',
    async () => {
      const onPatternClick = vi.fn();
      render(
        <ProblemLearningMeta
          patterns={[
            { id: 'two-pointers', label: 'Two pointers' },
            { id: 'missing-pattern', label: 'Missing pattern' },
          ]}
          difficulty={undefined}
          time={undefined}
          space={undefined}
          onPatternClick={onPatternClick}
          activePatternId={null}
        />,
      );

      fireEvent.click(screen.getByRole('button', { name: 'Two pointers' }));
      const missingPattern = screen.getByRole('button', { name: 'Missing pattern' });

      expect(missingPattern.hasAttribute('disabled')).toBe(true);
      fireEvent.click(missingPattern);
      expect(onPatternClick).not.toHaveBeenCalled();
      expect(await screen.findByText('Two Pointers', undefined, LAZY_WAIT)).toBeTruthy();
    },
    LAZY_TEST_TIMEOUT,
  );
});

describe('ProblemLearningMeta read-tier complexity', () => {
  afterEach(() => {
    cleanup();
  });

  it('shows Big-O values on a read-tier surface', () => {
    render(
      <PracticeAccessContext.Provider value={{ state: 'locked', reason: 'sign-in', read: true }}>
        <ProblemLearningMeta
          patterns={[]}
          difficulty="Easy"
          time="O(n)"
          space="O(1)"
          onPatternClick={null}
          activePatternId={null}
        />
      </PracticeAccessContext.Provider>,
    );

    expect(screen.getByRole('button', { name: 'Time O(n)' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Space O(1)' })).toBeTruthy();
    expect(screen.getByText('O(n)')).toBeTruthy();
    expect(screen.getByText('O(1)')).toBeTruthy();
  });

  it('scopes the headline Big-O to the reference when an alternative is selected', () => {
    const variants = [
      { lang: 'go', file: 'solution.go', text: 'func solve() {}' },
      { lang: 'go', file: 'variants/prefix-suffix.go', text: 'func solve() {}' },
    ];
    const content = {
      variants,
      active: 0,
      setActive: vi.fn(),
      code: variants[0],
      reference: variants[0]!.text,
      sourceState: 'ready' as const,
      retrySource: vi.fn(),
      hasReassemble: false,
      timeLabel: undefined,
      spaceLabel: undefined,
      streak: 0,
      theme: 'light' as const,
    };
    const meta = (
      <ProblemLearningMeta
        patterns={[{ id: 'two-pointers', label: 'Two pointers' }]}
        difficulty="Medium"
        time="O(n)"
        space="O(1)"
        onPatternClick={null}
        activePatternId={null}
      />
    );
    const { rerender } = render(
      <CodeStudioContentContext.Provider value={content}>{meta}</CodeStudioContentContext.Provider>,
    );
    expect(
      screen.queryByText(
        'Pattern, walkthrough, example notes, and Big-O describe the reference method.',
      ),
    ).toBeNull();

    rerender(
      <CodeStudioContentContext.Provider value={{ ...content, active: 1, code: variants[1] }}>
        {meta}
      </CodeStudioContentContext.Provider>,
    );
    expect(
      screen.getByText(
        'Pattern, walkthrough, example notes, and Big-O describe the reference method.',
      ),
    ).toBeTruthy();
  });

  it('scopes lesson cues even when no headline metadata is available', () => {
    const variants = [
      { lang: 'go', file: 'solution.go', text: 'func solve() {}' },
      { lang: 'go', file: 'variants/prefix-suffix.go', text: 'func solve() {}' },
    ];
    render(
      <CodeStudioContentContext.Provider
        value={{
          variants,
          active: 1,
          setActive: vi.fn(),
          code: variants[1],
          reference: variants[0]!.text,
          sourceState: 'ready',
          retrySource: vi.fn(),
          hasReassemble: false,
          timeLabel: undefined,
          spaceLabel: undefined,
          streak: 0,
          theme: 'light',
        }}
      >
        <ProblemLearningMeta
          patterns={[]}
          difficulty={undefined}
          time={undefined}
          space={undefined}
          onPatternClick={null}
          activePatternId={null}
        />
      </CodeStudioContentContext.Provider>,
    );
    expect(
      screen.getByText('Walkthrough and example notes describe the reference method.'),
    ).toBeTruthy();
  });

  it('keeps an unguided alternative visible without borrowing reference complexity', () => {
    const variants = [
      { lang: 'go', file: 'solution.go', text: 'func solve() {}' },
      { lang: 'go', file: 'variants/prefix-suffix.go', text: 'func solve() {}' },
    ];
    render(
      <CodeStudioContentContext.Provider
        value={{
          variants,
          active: 1,
          setActive: vi.fn(),
          code: variants[1],
          reference: variants[0]!.text,
          sourceState: 'ready',
          retrySource: vi.fn(),
          hasReassemble: false,
          timeLabel: undefined,
          spaceLabel: undefined,
          streak: 0,
          theme: 'light',
        }}
      >
        <ProblemLearningMeta
          patterns={[]}
          difficulty={undefined}
          time="O(n)"
          space="O(1)"
          onPatternClick={null}
          activePatternId={null}
        />
      </CodeStudioContentContext.Provider>,
    );

    fireEvent.click(screen.getByRole('button', { name: 'Selected method: Prefix Suffix' }));
    const dialog = screen.getByRole('dialog', { name: 'Prefix Suffix method' });
    expect(dialog.textContent).toContain('Trace the same example through both solutions.');
    expect(dialog.textContent).toContain('The reference Big-O does not describe this method.');
    expect(dialog.querySelector('dl')).toBeNull();
    expect(screen.getByRole('button', { name: 'Ref Time O(n)' })).toBeTruthy();
  });

  it('opens the selected alternative method guide with its own complexity', () => {
    const variants = [
      { lang: 'go', file: 'solution.go', text: 'func solve() {}' },
      {
        lang: 'go',
        file: 'variants/per-index-complement-search.go',
        text: 'func solve() {}',
        methodSummary: 'Search the sorted suffix for each complement.',
        methodTimeComplexity: 'O(n log n)',
        methodSpaceComplexity: 'O(1)',
      },
    ];
    render(
      <CodeStudioContentContext.Provider
        value={{
          variants,
          active: 1,
          setActive: vi.fn(),
          code: variants[1],
          reference: variants[0]!.text,
          sourceState: 'ready',
          retrySource: vi.fn(),
          hasReassemble: false,
          timeLabel: undefined,
          spaceLabel: undefined,
          streak: 0,
          theme: 'light',
        }}
      >
        <ProblemLearningMeta
          patterns={[]}
          difficulty={undefined}
          time="O(n)"
          space="O(1)"
          onPatternClick={null}
          activePatternId={null}
        />
      </CodeStudioContentContext.Provider>,
    );
    fireEvent.click(
      screen.getByRole('button', { name: 'Selected method: Per Index Complement Search' }),
    );
    const dialog = screen.getByRole('dialog', { name: 'Per Index Complement Search method' });
    expect(dialog.textContent).toContain('Search the sorted suffix for each complement.');
    expect(dialog.textContent).toContain('O(n log n)');
    expect(dialog.textContent).toContain('O(1)');
    expect(screen.getByRole('button', { name: 'Ref Time O(n)' })).toBeTruthy();
    expect(screen.getByText('Ref O(n)')).toBeTruthy();
    expect(
      screen.getByText('Walkthrough, example notes, and Big-O describe the reference method.'),
    ).toBeTruthy();
  });
});
