/**
 * @vitest-environment happy-dom
 */
import { describe, expect, it, vi } from 'vitest';
import { render, screen } from '@testing-library/react';
import type { SessionDraft } from '@linearbits/shared';

const { catalogMock } = vi.hoisted(() => ({ catalogMock: { getItem: vi.fn() } }));

vi.mock('@/content/catalogLive', () => ({
  useCatalog: () => ({ catalog: catalogMock }),
}));

vi.mock('@/content/taxonomy', () => ({
  getCategoryById: (id: string) => ({ id, title: id }),
}));

vi.mock('@/content/difficultyTint', () => ({
  DIFFICULTY_TINT: { Easy: '#0a0', Medium: '#aa0', Hard: '#a00' },
}));

import { SessionPreview } from './SessionPreview';

const draft: SessionDraft = {
  policyVersion: 'session-deterministic-v1',
  seed: 's',
  budgetMinutes: 30,
  totalMinutes: 30,
  items: [
    {
      itemId: 'two-sum',
      categoryId: 'arrays',
      difficulty: 'Easy',
      estimatedMinutes: 12,
      reason: 'warmup',
    },
    {
      itemId: 'ghost',
      categoryId: 'arrays',
      difficulty: 'Medium',
      estimatedMinutes: 18,
      reason: 'coverage',
    },
  ],
  categoryCoverage: [{ categoryId: 'arrays', count: 2 }],
  warnings: [],
};

const noop = {
  onStartNow: vi.fn(),
  onSaveAsPlan: vi.fn(),
  onShuffle: vi.fn(),
  onAdjust: vi.fn(),
};

describe('SessionPreview', () => {
  it('renders draft items the client catalog cannot open as unavailable', () => {
    catalogMock.getItem.mockImplementation((id: string) =>
      id === 'two-sum' ? { id, title: 'Two Sum' } : undefined,
    );
    render(<SessionPreview draft={draft} source="api" busy={false} {...noop} />);

    expect(screen.getByText('Two Sum')).toBeTruthy();
    // Unresolvable item falls back to its id and is flagged, not silently shown.
    expect(screen.getByText('ghost')).toBeTruthy();
    expect(screen.getByText('not available offline')).toBeTruthy();
  });

  it('shows interleaved categories in the same order the session runs them', () => {
    catalogMock.getItem.mockImplementation((id: string) => ({ id, title: id }));
    render(
      <SessionPreview
        draft={{
          ...draft,
          items: [
            draft.items[0]!,
            { ...draft.items[1]!, itemId: 'graph-item', categoryId: 'graphs' },
            draft.items[1]!,
          ],
          categoryCoverage: [
            { categoryId: 'arrays', count: 2 },
            { categoryId: 'graphs', count: 1 },
          ],
        }}
        source="api"
        busy={false}
        {...noop}
      />,
    );

    expect(screen.getAllByRole('listitem').map((row) => row.textContent)).toEqual([
      expect.stringContaining('two-sum'),
      expect.stringContaining('graph-item'),
      expect.stringContaining('ghost'),
    ]);
  });

  it('surfaces the focus_unknown and focus_relaxed warnings', () => {
    catalogMock.getItem.mockImplementation((id: string) => ({ id, title: id }));
    render(
      <SessionPreview
        draft={{ ...draft, warnings: ['focus_unknown', 'focus_relaxed'] }}
        source="api"
        busy={false}
        {...noop}
      />,
    );

    expect(screen.getByText(/match your focus/i)).toBeTruthy();
    expect(screen.getByText(/added related ones/i)).toBeTruthy();
  });

  it('explains a session that uses the permitted budget slack', () => {
    catalogMock.getItem.mockImplementation((id: string) => ({ id, title: id }));
    render(
      <SessionPreview
        draft={{
          ...draft,
          totalMinutes: 32,
          items: draft.items.map((item, index) => ({
            ...item,
            estimatedMinutes: index === 1 ? 20 : item.estimatedMinutes,
          })),
        }}
        source="api"
        busy={false}
        {...noop}
      />,
    );

    expect(screen.getByText('This session runs a little over budget.')).toBeTruthy();
  });

  it('shows the save error while keeping the retry buttons available', () => {
    catalogMock.getItem.mockImplementation((id: string) => ({ id, title: id }));
    render(
      <SessionPreview
        draft={draft}
        source="api"
        busy={false}
        saveError="Couldn’t save the session. Try again."
        {...noop}
      />,
    );

    expect(screen.getByRole('alert').textContent).toMatch(/save the session/i);
    // The act-on-it buttons stay enabled — they are the retry.
    expect(screen.getByRole('button', { name: /start now/i })).toHaveProperty('disabled', false);
    expect(screen.getByRole('button', { name: /save session/i })).toHaveProperty('disabled', false);
  });

  it('keeps the bookmark under the small Pro lock when saving is plan-held', () => {
    catalogMock.getItem.mockImplementation((id: string) => ({ id, title: id }));
    const { rerender } = render(
      <SessionPreview draft={draft} source="api" busy={false} saveLocked {...noop} />,
    );
    const save = screen.getByRole('button', { name: 'Save session (locked)' });
    expect(save.querySelector('.lucide-bookmark-plus')).toBeTruthy();
    expect(save.querySelector('[data-pro-lock]')).toBeTruthy();
    expect(save).toHaveProperty('disabled', false);

    rerender(<SessionPreview draft={draft} source="api" busy={false} {...noop} />);
    expect(
      screen.getByRole('button', { name: 'Save session' }).querySelector('[data-pro-lock]'),
    ).toBeNull();
  });
});
