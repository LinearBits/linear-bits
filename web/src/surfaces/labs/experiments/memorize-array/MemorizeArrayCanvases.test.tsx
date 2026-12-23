/**
 * @vitest-environment happy-dom
 */
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { staticCatalog } from '@/content/staticCatalog';
import { briefFor } from '@/content/problemBriefs';
import { Rating } from 'ts-fsrs';
import {
  ARRAY_MEMORY_PROBLEMS,
  ARRAY_MEMORY_PROBLEM_IDS,
  type ArrayMemoryProblemId,
} from '@/content/memorizeArrayData';
import { MEMORY_SCENE_VISUALS } from '@/surfaces/learning/learn/memory-scenes/memorySceneVisuals';
import {
  createEmptyMemorizeArrayState,
  readMemorizeArrayState,
  subscribeMemorizeArrayState,
  useMemorizeArrayState,
  writeMemorizeArrayState,
} from '@/store/learn/memorizeArrayState';
import { STORAGE_KEYS } from '@/store/storageKeys';

const scheduleReviewRating = vi.fn();
const scheduleReflectionReview = vi.fn();

vi.mock('@/store/persistence/srs', () => ({
  scheduleReviewRating: (...args: unknown[]) => scheduleReviewRating(...args),
  scheduleReflectionReview: (...args: unknown[]) => scheduleReflectionReview(...args),
}));
vi.mock('@linearbits/code-puzzle/ReassemblePane', () => ({
  ReassemblePane: ({ onComplete }: { onComplete: () => void }) => (
    <button tabIndex={0} type="button" onClick={onComplete}>
      Complete code puzzle
    </button>
  ),
}));

import { MemorizeArrayCanvases } from './MemorizeArrayCanvases';

const problems = ARRAY_MEMORY_PROBLEMS.map((memory) => {
  const item = staticCatalog.getItem(memory.id);
  return {
    memory,
    item,
    brief: item ? briefFor(item) : undefined,
  };
});

const solution = {
  code: {
    text: ['function solve(nums) {', '  const seen = new Map();', '  return [];', '}'].join('\n'),
    lang: 'javascript',
    file: 'solution.js',
  },
  pieces: [
    { id: 'a', code: 'function solve(nums) {', role: 'signature' },
    { id: 'b', code: 'return [];\n}', role: 'return' },
  ],
  source: 'api' as const,
};

function props(
  canvas: React.ComponentProps<typeof MemorizeArrayCanvases>['canvas'],
  overrides: Partial<React.ComponentProps<typeof MemorizeArrayCanvases>> = {},
): React.ComponentProps<typeof MemorizeArrayCanvases> {
  return {
    canvas,
    problems,
    activeProblemId: ARRAY_MEMORY_PROBLEM_IDS[0],
    sessionIds: ARRAY_MEMORY_PROBLEM_IDS.slice(0, 2),
    state: createEmptyMemorizeArrayState(),
    srsCards: {},
    proficiencyFor: () => 0,
    bandFor: () => 'New',
    solution,
    solutionLoading: false,
    language: 'python',
    onSelectProblem: vi.fn(),
    onOpenCanvas: vi.fn(),
    onStartReview: vi.fn(),
    onOpenStudio: vi.fn(),
    onRetrySolution: vi.fn(),
    ...overrides,
  };
}

describe('MemorizeArrayCanvases', () => {
  beforeEach(() => {
    localStorage.clear();
    writeMemorizeArrayState(createEmptyMemorizeArrayState());
    scheduleReviewRating.mockClear();
    scheduleReflectionReview.mockClear();
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  function countStoreWrites() {
    const writes = { count: 0 };
    const unsubscribe = subscribeMemorizeArrayState(() => {
      writes.count += 1;
    });
    return { writes, unsubscribe };
  }

  function typeInto(field: HTMLElement, text: string) {
    for (let length = 1; length <= text.length; length += 1) {
      fireEvent.change(field, { target: { value: text.slice(0, length) } });
    }
  }

  it('requires reveal and schedules exactly one FSRS flashcard rating', () => {
    render(<MemorizeArrayCanvases {...props('flashcards')} />);
    const good = screen.getByRole('button', { name: /Good/ });
    expect(good.hasAttribute('disabled')).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: /Reveal answer/ }));
    fireEvent.click(good);
    fireEvent.click(good);

    expect(scheduleReviewRating).toHaveBeenCalledTimes(1);
    expect(scheduleReviewRating).toHaveBeenCalledWith(ARRAY_MEMORY_PROBLEM_IDS[0], Rating.Good);
  });

  it('leaves browser chords and focused-button Space alone instead of grading', () => {
    render(<MemorizeArrayCanvases {...props('flashcards')} />);
    const reveal = screen.getByRole('button', { name: /Reveal answer/ });
    fireEvent.keyDown(reveal, { key: ' ', code: 'Space' });
    expect(screen.getByRole('button', { name: /Good/ }).hasAttribute('disabled')).toBe(true);

    fireEvent.keyDown(document.body, { key: ' ', code: 'Space' });
    fireEvent.keyDown(document.body, { key: '3', metaKey: true });
    fireEvent.keyDown(document.body, { key: '3', ctrlKey: true });
    expect(scheduleReviewRating).not.toHaveBeenCalled();

    fireEvent.keyDown(document.body, { key: '3' });
    expect(scheduleReviewRating).toHaveBeenCalledTimes(1);
  });

  it('renders all 29 Array City stops exactly once in the story route', () => {
    render(<MemorizeArrayCanvases {...props('story')} />);
    const route = screen.getByRole('navigation', { name: 'Array City story stops' });
    const stops = within(route).getAllByRole('button');
    expect(stops).toHaveLength(29);
    for (const title of ARRAY_MEMORY_PROBLEMS.map(({ title }) => title)) {
      expect(stops.filter((button) => button.textContent?.includes(title))).toHaveLength(1);
    }
  });

  it('makes the City and District canvas contract visible in the atlas', () => {
    render(<MemorizeArrayCanvases {...props('atlas')} />);

    expect(screen.getByText('City myth')).toBeTruthy();
    expect(screen.getByText('Why this order aids memory')).toBeTruthy();
    const routeMap = screen.getByRole('navigation', { name: 'Array City route map' });
    expect(within(routeMap).getAllByRole('listitem')).toHaveLength(8);
    expect(within(routeMap).getByText(/Ticket Raven/)).toBeTruthy();
    expect(within(routeMap).getByText(/ledger \/ matching tickets/)).toBeTruthy();
  });

  it('turns every landmark into a two-beat scene with a one-breath hook', () => {
    const { container, rerender } = render(<MemorizeArrayCanvases {...props('story')} />);

    for (const problem of ARRAY_MEMORY_PROBLEMS) {
      const scene = MEMORY_SCENE_VISUALS[problem.id];
      rerender(<MemorizeArrayCanvases {...props('story', { activeProblemId: problem.id })} />);

      const beat = container.querySelector('.memory-story-scene > blockquote');
      expect(beat?.textContent).toContain(problem.storyBeat);
      expect(beat?.textContent).toContain(scene.description);
      expect(container.querySelector('.memory-scene-frame--story figcaption')?.textContent).toBe(
        scene.memoryHook,
      );
      expect(scene.memoryHook.trim().split(/\s+/).length).toBeLessThanOrEqual(12);
    }
  });

  it('requires one self-test before revealing the complete nested landmark canvas', () => {
    render(<MemorizeArrayCanvases {...props('story')} />);

    expect(screen.getByText('Recognition cue')).toBeTruthy();
    const reveal = screen.getByRole('button', { name: 'Reveal nested mechanism canvas' });
    expect(reveal.hasAttribute('disabled')).toBe(true);

    fireEvent.change(screen.getByRole('textbox', { name: 'Self-test blank' }), {
      target: { value: 'Unsorted target pair → prior values → check complement first.' },
    });
    expect(reveal.hasAttribute('disabled')).toBe(false);
    fireEvent.click(reveal);

    expect(screen.getByText('Mechanism cast')).toBeTruthy();
    expect(screen.getByText('Unsorted Tickets Scout')).toBeTruthy();
    expect(screen.getByText('Step theater')).toBeTruthy();
    expect(screen.getByLabelText('Mechanism canvas sketch')).toBeTruthy();
    expect(screen.getByText('Pitfall monster')).toBeTruthy();
    expect(screen.getByText('The Complement Ledger Snare')).toBeTruthy();
    expect(screen.getByText('Edge-case doors')).toBeTruthy();
    expect(screen.getByText('The Unsorted Tickets side door')).toBeTruthy();
    expect(screen.getByText('Contrast prop')).toBeTruthy();
    expect(screen.getByText(/Carry the complement ledger/)).toBeTruthy();
    expect(screen.getByRole('list', { name: '5-item active-recall quiz' }).children).toHaveLength(
      5,
    );
  });

  it('renders the authored Product Forge landmark mechanics and interference guards', () => {
    render(
      <MemorizeArrayCanvases
        {...props('story', { activeProblemId: 'prep-arrays-self-exclude-product' })}
      />,
    );

    expect(screen.getByText(/No division \+ self-exclusion/)).toBeTruthy();
    fireEvent.change(screen.getByRole('textbox', { name: 'Self-test blank' }), {
      target: { value: 'Write the left product before consuming the current crate.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Reveal nested mechanism canvas' }));

    expect(screen.getByText('Clay mold')).toBeTruthy();
    expect(screen.getByText('Twin Furnace Goats')).toBeTruthy();
    expect(screen.getByText('Copper Cursor i')).toBeTruthy();
    expect(screen.getByText('Ash Cursor j')).toBeTruthy();
    expect(screen.getByLabelText('Mechanism canvas sketch').textContent).toContain('EAST BELT');
    expect(screen.getByText('The Division Basilisk')).toBeTruthy();
    expect(screen.getByText('One Zero Door')).toBeTruthy();
    expect(screen.getByText('Twin Zero Door')).toBeTruthy();
    expect(screen.getByText('Negative Spark Door')).toBeTruthy();
    expect(screen.getByText(/split apron with one hole/)).toBeTruthy();

    const quiz = screen.getByRole('list', { name: '5-item active-recall quiz' });
    expect(quiz.children).toHaveLength(5);
    expect(within(quiz).getByText('What is in East Hopper when it stamps mold i?')).toBeTruthy();
  });

  it('builds a copyable nested-canvas story forge prompt for the active landmark', () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: { writeText },
    });

    render(<MemorizeArrayCanvases {...props('forge')} />);
    const prompt = screen.getByRole('textbox', {
      name: 'Array story forge prompt',
    }) as HTMLTextAreaElement;
    expect(prompt.value).toContain('Mode: problem');
    expect(prompt.value).toContain('Unsorted Two Sum');
    expect(screen.getByRole('heading', { name: 'Filled problem prompt' })).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: 'Whole city' }));
    expect(prompt.value).toContain('Mode: city');
    fireEvent.click(screen.getAllByRole('button', { name: 'Copy prompt' })[0]!);
    expect(writeText).toHaveBeenCalledTimes(1);
    expect(writeText.mock.calls[0]?.[0]).toContain('Nested canvas contract');
  });

  it('keeps the active problem-specific scene across recall canvases', () => {
    const first = ARRAY_MEMORY_PROBLEM_IDS[0];
    const second = ARRAY_MEMORY_PROBLEM_IDS[1];
    const onSelectProblem = vi.fn();
    const { container, rerender } = render(
      <MemorizeArrayCanvases
        {...props('flashcards', { activeProblemId: first, onSelectProblem })}
      />,
    );

    expect(container.querySelector(`[data-memory-scene="${first}"]`)).toBeTruthy();

    rerender(
      <MemorizeArrayCanvases {...props('story', { activeProblemId: first, onSelectProblem })} />,
    );
    fireEvent.click(screen.getByRole('button', { name: /^Next$/ }));
    expect(onSelectProblem).toHaveBeenLastCalledWith(second);

    rerender(
      <MemorizeArrayCanvases {...props('story', { activeProblemId: second, onSelectProblem })} />,
    );
    expect(container.querySelector(`[data-memory-scene="${second}"][role="img"]`)).toBeTruthy();

    rerender(<MemorizeArrayCanvases {...props('mnemonics')} />);
    const mnemonicScenes = container.querySelectorAll('[data-memory-scene]');
    expect(mnemonicScenes).toHaveLength(3);
    expect([...mnemonicScenes].every((scene) => scene.getAttribute('aria-hidden') === 'true')).toBe(
      true,
    );
  });

  it('covers all nine contrast sets including all six sorting invariants', () => {
    render(<MemorizeArrayCanvases {...props('contrasts')} />);
    const sets = screen.getByRole('navigation', { name: 'Contrast sets' });
    expect(within(sets).getAllByRole('button')).toHaveLength(9);
    fireEvent.click(within(sets).getByRole('button', { name: /Six sorting invariants/ }));
    for (const title of [
      'Bubble Sort',
      'Selection Sort',
      'Insertion Sort',
      'Merge Sort',
      'Quick Sort',
      'Heap Sort',
    ]) {
      expect(screen.getByRole('heading', { name: title })).toBeTruthy();
    }
  });

  it('gates code reconstruction behind ordered steps and a code gap', async () => {
    render(<MemorizeArrayCanvases {...props('rebuild')} />);

    fireEvent.click(screen.getByRole('button', { name: 'Move step 3 up' }));
    fireEvent.click(screen.getByRole('button', { name: 'Move step 2 up' }));
    fireEvent.click(screen.getByRole('button', { name: 'Check order' }));

    const gap = screen.getByRole('textbox', { name: 'Missing line' });
    fireEvent.change(gap, { target: { value: 'function solve(nums) {' } });
    fireEvent.click(screen.getByRole('button', { name: 'Check line' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Complete code puzzle' }));
    expect(screen.getByText('Assemble the implementation')).toBeTruthy();
  });

  it('persists a private teach-back note and grades confidence once', () => {
    const activeProblemId: ArrayMemoryProblemId = ARRAY_MEMORY_PROBLEM_IDS[0];
    render(<MemorizeArrayCanvases {...props('teach-back', { activeProblemId })} />);

    const notebook = screen.getByLabelText('Teach-back notes');
    fireEvent.change(notebook, {
      target: { value: 'I would teach the complement invariant.' },
    });
    fireEvent.blur(notebook);
    fireEvent.click(screen.getByRole('button', { name: 'Confidence 4 of 5' }));
    fireEvent.click(screen.getByRole('button', { name: 'Confidence 4 of 5' }));

    expect(readMemorizeArrayState().problems[activeProblemId]?.teachBackNote).toBe(
      'I would teach the complement invariant.',
    );
    expect(scheduleReflectionReview).toHaveBeenCalledTimes(1);
    expect(scheduleReflectionReview).toHaveBeenCalledWith(activeProblemId, 4);
  });

  it('keeps typing local and commits a free-text note once on blur', () => {
    const activeProblemId: ArrayMemoryProblemId = ARRAY_MEMORY_PROBLEM_IDS[0];
    render(<MemorizeArrayCanvases {...props('teach-back', { activeProblemId })} />);
    const notebook = screen.getByPlaceholderText(/Recognize:/) as HTMLTextAreaElement;
    const { writes, unsubscribe } = countStoreWrites();

    typeInto(notebook, 'complement');
    expect(notebook.value).toBe('complement');
    expect(writes.count).toBe(0);

    fireEvent.blur(notebook);
    fireEvent.blur(notebook);
    unsubscribe();
    expect(writes.count).toBe(1);
    expect(readMemorizeArrayState().problems[activeProblemId]?.teachBackNote).toBe('complement');
  });

  it('commits a story anchor after the typing goes idle', () => {
    vi.useFakeTimers();
    const activeProblemId: ArrayMemoryProblemId = ARRAY_MEMORY_PROBLEM_IDS[0];
    render(<MemorizeArrayCanvases {...props('story', { activeProblemId })} />);
    const anchor = screen.getByPlaceholderText(/only you will instantly remember/);
    const { writes, unsubscribe } = countStoreWrites();

    typeInto(anchor, 'raven desk');
    vi.advanceTimersByTime(399);
    expect(writes.count).toBe(0);
    vi.advanceTimersByTime(1);
    unsubscribe();
    expect(writes.count).toBe(1);
    expect(readMemorizeArrayState().problems[activeProblemId]?.storyAnchor).toBe('raven desk');
  });

  it('flushes a pending draft to its own problem on switch and on unmount', () => {
    const [first, second] = ARRAY_MEMORY_PROBLEM_IDS;
    const { rerender, unmount } = render(
      <MemorizeArrayCanvases {...props('teach-back', { activeProblemId: first })} />,
    );
    fireEvent.change(screen.getByPlaceholderText(/Recognize:/), { target: { value: 'first' } });

    rerender(<MemorizeArrayCanvases {...props('teach-back', { activeProblemId: second })} />);
    expect(readMemorizeArrayState().problems[first]?.teachBackNote).toBe('first');
    const notebook = screen.getByPlaceholderText(/Recognize:/) as HTMLTextAreaElement;
    expect(notebook.value).toBe('');

    fireEvent.change(notebook, { target: { value: 'second' } });
    unmount();
    expect(readMemorizeArrayState().problems[second]?.teachBackNote).toBe('second');
    expect(readMemorizeArrayState().problems[first]?.teachBackNote).toBe('first');
  });

  it('shows a note another tab saved once the local draft has landed', () => {
    const activeProblemId: ArrayMemoryProblemId = ARRAY_MEMORY_PROBLEM_IDS[0];
    render(<StoreBoundCanvases {...props('teach-back', { activeProblemId })} />);
    const notebook = screen.getByPlaceholderText(/Recognize:/) as HTMLTextAreaElement;
    fireEvent.change(notebook, { target: { value: 'mine' } });
    fireEvent.blur(notebook);

    const otherTab = readMemorizeArrayState();
    localStorage.setItem(
      STORAGE_KEYS.MEMORIZE_ARRAY_STATE,
      JSON.stringify({
        ...otherTab,
        problems: {
          ...otherTab.problems,
          [activeProblemId]: { ...otherTab.problems[activeProblemId], teachBackNote: 'theirs' },
        },
      }),
    );
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: STORAGE_KEYS.MEMORIZE_ARRAY_STATE }));
    });
    expect(notebook.value).toBe('theirs');

    fireEvent.change(notebook, { target: { value: 'theirs + mine' } });
    fireEvent.blur(notebook);
    expect(readMemorizeArrayState().problems[activeProblemId]?.teachBackNote).toBe('theirs + mine');
  });

  it('flushes a pending draft when the tab is hidden', () => {
    const activeProblemId: ArrayMemoryProblemId = ARRAY_MEMORY_PROBLEM_IDS[0];
    render(<MemorizeArrayCanvases {...props('teach-back', { activeProblemId })} />);
    fireEvent.change(screen.getByPlaceholderText(/Recognize:/), { target: { value: 'red door' } });

    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    try {
      document.dispatchEvent(new Event('visibilitychange'));
    } finally {
      visibility.mockRestore();
    }
    expect(readMemorizeArrayState().problems[activeProblemId]?.teachBackNote).toBe('red door');
  });
});

/** The page's wiring: the canvases read the live store, as MemorizeArrayPage passes it. */
function StoreBoundCanvases(canvasProps: React.ComponentProps<typeof MemorizeArrayCanvases>) {
  const state = useMemorizeArrayState();
  return <MemorizeArrayCanvases {...canvasProps} state={state} />;
}
