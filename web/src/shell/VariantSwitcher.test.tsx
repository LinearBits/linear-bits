/** @vitest-environment happy-dom */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { clearContentBodyCaches } from '@/platform/api/contentBodyCache';
import { VariantSwitcher } from './VariantSwitcher';

const mocks = vi.hoisted(() => ({
  pullContentProblem: vi.fn(),
}));

vi.mock('@/platform/api/contentApi', () => ({
  pullContentProblem: (...args: unknown[]) => mocks.pullContentProblem(...args),
  pullContentProblemBrief: async () => null,
  pullContentItemResult: async () => ({ ok: true, status: 200, data: null }),
  pullContentCheckpointResult: async () => ({ ok: true, status: 200, data: null }),
  clearContentProblemCache: () => {},
}));

vi.mock('@/core/registry', () => ({
  getProblemAnimations: () => [
    { id: 'a', title: 'Bars', variant: 'One' },
    { id: 'b', title: 'Bars', variant: 'Two' },
  ],
}));

describe('VariantSwitcher', () => {
  beforeEach(() => {
    mocks.pullContentProblem.mockReset();
  });

  it('requests the item-scoped body the studio prefetch already warmed', async () => {
    mocks.pullContentProblem.mockResolvedValue({ animations: [] });

    render(
      <VariantSwitcher
        problemId="two-sum"
        itemId="arrays-two-sum"
        activeId="a"
        onSelect={vi.fn()}
      />,
    );

    await waitFor(() => expect(mocks.pullContentProblem).toHaveBeenCalled());
    expect(mocks.pullContentProblem).toHaveBeenCalledWith('two-sum', 'arrays-two-sum');
  });

  it('keeps both animation choices available in the bar surface with readable active text', () => {
    mocks.pullContentProblem.mockResolvedValue({ animations: [] });
    const onSelect = vi.fn();
    render(<VariantSwitcher problemId="two-sum" activeId="a" onSelect={onSelect} surface="bar" />);

    const group = screen.getByRole('group', { name: 'Animation variant' });
    expect(group).toBeTruthy();
    expect(
      screen
        .getByRole('button', { name: 'Bars · One', pressed: true })
        .classList.contains('text-ink'),
    ).toBe(true);
    fireEvent.click(screen.getByRole('button', { name: 'Bars · Two' }));
    expect(onSelect).toHaveBeenCalledWith('b');
  });

  it('reloads animation labels when cached bodies are dropped', async () => {
    mocks.pullContentProblem.mockResolvedValue({
      animations: [
        { animationId: 'a', label: 'Guest one', sortOrder: 0 },
        { animationId: 'b', label: 'Guest two', sortOrder: 1 },
      ],
    });

    render(<VariantSwitcher problemId="two-sum" activeId="a" onSelect={vi.fn()} />);
    expect(await screen.findByRole('button', { name: 'Bars · Guest one' })).toBeTruthy();

    mocks.pullContentProblem.mockResolvedValue({
      animations: [
        { animationId: 'a', label: 'Unlocked one', sortOrder: 0 },
        { animationId: 'b', label: 'Unlocked two', sortOrder: 1 },
      ],
    });
    act(() => {
      clearContentBodyCaches();
    });

    expect(await screen.findByRole('button', { name: 'Bars · Unlocked one' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Bars · Guest one' })).toBeNull();
  });

  it('drops cached animation labels when the reload fails', async () => {
    mocks.pullContentProblem.mockResolvedValueOnce({
      animations: [
        { animationId: 'a', label: 'Guest one', sortOrder: 0 },
        { animationId: 'b', label: 'Guest two', sortOrder: 1 },
      ],
    });

    render(<VariantSwitcher problemId="two-sum" activeId="a" onSelect={vi.fn()} />);
    expect(await screen.findByRole('button', { name: 'Bars · Guest one' })).toBeTruthy();

    mocks.pullContentProblem.mockRejectedValueOnce(new Error('offline'));
    act(() => {
      clearContentBodyCaches();
    });

    expect(await screen.findByRole('button', { name: 'Bars · One' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Bars · Guest one' })).toBeNull();
  });
});
