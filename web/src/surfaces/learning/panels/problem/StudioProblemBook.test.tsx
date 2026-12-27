/**
 * @vitest-environment happy-dom
 */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import type { Item } from '@/content/types';
import { useCanvasActions, useCanvasStatic } from '@/surfaces/collaboration/canvas';

const coachAvailable = vi.hoisted(() => vi.fn(() => false));
const overviewPaints = vi.hoisted(() => [] as Array<{ itemId: string; pick: string | null }>);

vi.mock('@/surfaces/learning/learn/studio/CodeStudio', () => ({
  CodeStudioProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock('@/surfaces/learning/learn/problems/ProblemRecallDojo', () => ({
  ProblemRecallDojoProvider: ({ children }: { children: React.ReactNode }) => <>{children}</>,
}));
vi.mock('@/surfaces/learning/panels/problem/ProblemOverviewBody', () => ({
  ProblemOverviewBody: ({ coach }: { coach?: React.ReactNode }) => {
    const { selectedPatternLessonId, item } = useCanvasStatic();
    const { openPatternLesson } = useCanvasActions();
    overviewPaints.push({ itemId: item.id, pick: selectedPatternLessonId ?? null });
    return (
      <>
        <button tabIndex={0} type="button" onClick={() => openPatternLesson?.('two-pointers')}>
          {selectedPatternLessonId ?? 'none'}
        </button>
        {coach}
      </>
    );
  },
}));
vi.mock('@/surfaces/learning/learn/ai/useAiCoachAvailable', () => ({
  useAiCoachAvailable: () => coachAvailable(),
}));
const echoes = vi.hoisted(() => ({
  load: vi.fn(async () => ({})),
}));
vi.mock('@/content/echoes', () => ({
  loadEchoIndex: echoes.load,
  echoesForText: () => [],
}));
vi.mock('@/surfaces/learning/learn/ai/AiCoachPanel', () => ({
  AiCoachPanel: ({ item, context }: { item: Item; context: string }) => (
    <div data-testid="problem-book-coach" data-item-id={item.id} data-context={context} />
  ),
}));

import { StudioProblemBook } from './StudioProblemBook';

const item = (id: string) => ({ id, title: id, kind: 'problem', tags: [] }) as unknown as Item;

describe('StudioProblemBook', () => {
  it('keeps problem coaching in a closed popover, feature gated, and reset on problem change', () => {
    coachAvailable.mockReturnValue(false);
    const view = render(<StudioProblemBook item={item('a')} />);
    expect(screen.queryByRole('button', { name: 'Ask AI Coach' })).toBeNull();

    coachAvailable.mockReturnValue(true);
    view.rerender(<StudioProblemBook item={item('a')} />);
    const trigger = screen.getByRole('button', { name: 'Ask AI Coach' });
    expect(screen.queryByTestId('problem-book-coach')).toBeNull();
    fireEvent.click(trigger);
    const dialog = screen.getByRole('dialog', { name: 'AI Coach' });
    expect(dialog.contains(screen.getByTestId('problem-book-coach'))).toBe(true);
    expect(screen.getByTestId('problem-book-coach').getAttribute('data-context')).toBe('problem');
    expect(dialog.contains(screen.getByLabelText('Code pattern to search for echoes'))).toBe(true);

    view.rerender(<StudioProblemBook item={item('b')} />);
    expect(screen.getAllByRole('button', { name: 'Ask AI Coach' })).toHaveLength(1);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(screen.queryByTestId('problem-book-coach')).toBeNull();
  });

  it('tells a failed Code Echoes read apart from an empty match', async () => {
    coachAvailable.mockReturnValue(true);
    render(<StudioProblemBook item={item('a')} />);
    fireEvent.click(screen.getByRole('button', { name: 'Ask AI Coach' }));
    const input = screen.getByLabelText('Code pattern to search for echoes') as HTMLInputElement;
    // No comment-only `// <title>` query is sent on the learner's behalf.
    expect(input.value).toBe('');
    fireEvent.change(input, { target: { value: 'left, right = 0, len(nums) - 1' } });

    echoes.load.mockRejectedValueOnce(new Error('down'));
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Find echoes' })));
    expect(screen.getByRole('alert').textContent).toContain('could not load');
    expect(screen.queryByText(/No structural echoes/)).toBeNull();

    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Find echoes' })));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByText(/No structural echoes/)).toBeTruthy();
  });

  it("drops the previous problem's pattern pick when the hub moves to another problem", () => {
    coachAvailable.mockReturnValue(false);
    const view = render(<StudioProblemBook item={item('a')} />);
    act(() => screen.getByRole('button').click());
    expect(screen.getByRole('button').textContent).toBe('two-pointers');

    overviewPaints.length = 0;
    view.rerender(<StudioProblemBook item={item('b')} />);
    expect(screen.getByRole('button').textContent).toBe('none');
    // Not even one render of the next problem carries the old pick.
    expect(overviewPaints.filter((p) => p.itemId === 'b' && p.pick !== null)).toEqual([]);
  });
});
