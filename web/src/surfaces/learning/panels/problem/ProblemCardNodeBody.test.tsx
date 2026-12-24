// @vitest-environment happy-dom
import { describe, expect, it, vi } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { CanvasActionsContext, type CanvasActions } from '@/lib/canvas/canvasActions';
import { ProblemCardNodeBody } from './ProblemCardNodeBody';

vi.mock('@/surfaces/collaboration/board', () => ({
  useBoard: () => ({
    setNodes: vi.fn(),
  }),
}));

vi.mock('@/surfaces/learning/sync/useProblemBrief', () => ({
  useProblemBrief: () => ({
    brief: {
      statements: ['Given an array of integers, return indices of the two numbers.'],
      cases: [{ input: '[2, 7, 11, 15], target = 9', output: '[0, 1]' }],
      constraints: ['2 <= nums.length <= 10^4'],
    },
  }),
}));

const copyText = vi.fn().mockResolvedValue(true);

vi.mock('@/platform/clipboard', () => ({
  copyText: (text: string) => copyText(text),
}));

const enterProblemInMode = vi.fn();

vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => ({
    mode: 'visualize',
    enterProblemInMode,
  }),
}));

const mockItems = [
  {
    id: 'two-sum',
    title: 'Two Sum',
    kind: 'problem',
    difficulty: 'easy',
    summary: 'Find two numbers that add up to target.',
    tags: ['array', 'hash-table'],
  },
  {
    id: 'valid-anagram',
    title: 'Valid Anagram',
    kind: 'problem',
    difficulty: 'easy',
    summary: 'Check if two strings are anagrams.',
    tags: ['string', 'hash-table'],
  },
];

vi.mock('@/content/catalogLive', () => ({
  useLiveCatalog: () => ({
    items: mockItems,
    getItem: (id: string) => mockItems.find((i) => i.id === id) ?? mockItems[0],
  }),
}));

describe('ProblemCardNodeBody', () => {
  it('renders problem title and statement tab by default', () => {
    render(<ProblemCardNodeBody problemId="two-sum" />);

    expect(screen.getAllByText('Two Sum').length).toBeGreaterThan(0);
    expect(screen.getByText('easy')).toBeDefined();
    expect(screen.getByText('Statement')).toBeDefined();
    expect(screen.getByText(/Given an array of integers/)).toBeDefined();
  });

  it('switches between Statement, Starter Code, and Test Cases tabs', async () => {
    copyText.mockClear();
    render(<ProblemCardNodeBody problemId="two-sum" />);

    // Switch to Starter Code tab
    const codeTab = screen.getByRole('button', { name: /Starter Code/i });
    fireEvent.click(codeTab);

    for (const [lang, signature] of [
      ['typescript', /function solve\(\.\.\.args: unknown\[\]\)/],
      ['python', /def solve\(\*args\):/],
      ['javascript', /function solve\(\.\.\.args\)/],
    ] as const) {
      fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${lang}$`, 'i') }));
      const code = screen.getByText(signature).textContent ?? '';
      expect(code, lang).toContain(
        'Open "Two Sum" in Studio to load its problem starter signature.',
      );
      expect(code, lang).not.toMatch(
        /twoSum|two_sum|assertEqual|new Map|\bleft\b|\bright\b|\bseen\b/,
      );
      fireEvent.click(screen.getByRole('button', { name: /^(Copy|Copied)$/i }));
      await vi.waitFor(() => {
        expect(copyText).toHaveBeenLastCalledWith(code);
      });
      expect(await screen.findByRole('button', { name: /Copied/i })).toBeDefined();
    }

    // Switch to Test Cases tab
    const testTab = screen.getByRole('button', { name: /Test Cases/i });
    fireEvent.click(testTab);
    expect(screen.getByText(/Runner Verification/i)).toBeDefined();
  });

  it('hands the test cases off to Run Studio instead of simulating a run', () => {
    render(<ProblemCardNodeBody problemId="two-sum" />);

    fireEvent.click(screen.getByRole('button', { name: /Test Cases/i }));
    fireEvent.click(screen.getByRole('button', { name: /Open in Studio/i }));

    expect(enterProblemInMode).toHaveBeenCalledWith('two-sum', 'learn');
    expect(screen.queryByText(/passed successfully/i)).toBeNull();
  });

  it('switches to a different problem when selected from dropdown', () => {
    render(<ProblemCardNodeBody problemId="two-sum" />);

    const select = screen.getByRole('combobox', { name: /Select Problem/i });
    fireEvent.change(select, { target: { value: 'valid-anagram' } });

    expect(screen.getAllByText('Valid Anagram').length).toBeGreaterThan(0);
  });

  it('follows a problem a collaborator or a canvas undo writes to the node data', () => {
    const data = { kind: 'problem-card', title: 'Two Sum', collapsed: false, problemId: 'two-sum' };
    const { rerender } = render(<ProblemCardNodeBody data={data} />);
    const select = screen.getByRole('combobox', { name: /Select Problem/i }) as HTMLSelectElement;
    expect(select.value).toBe('two-sum');

    rerender(
      <ProblemCardNodeBody
        data={{ ...data, title: 'Valid Anagram', problemId: 'valid-anagram' }}
      />,
    );

    expect(select.value).toBe('valid-anagram');
    expect(screen.getAllByText('Valid Anagram').length).toBeGreaterThan(0);
  });

  it('shows a read-only seat the pick without letting it change the room card', () => {
    render(
      <CanvasActionsContext.Provider value={{ canModifyCanvas: false } as CanvasActions}>
        <ProblemCardNodeBody problemId="two-sum" />
      </CanvasActionsContext.Provider>,
    );

    const select = screen.getByRole('combobox', { name: /Select Problem/i }) as HTMLSelectElement;
    expect(select.value).toBe('two-sum');
    expect(select.disabled).toBe(true);
  });
});
