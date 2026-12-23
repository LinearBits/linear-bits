/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import type { SessionBuilderApi } from './useSessionBuilder';

const access = vi.hoisted(() => ({
  canMark: true,
  canSave: true,
  savesToAccount: true,
  pending: false,
  planUnresolved: false,
  requireAccount: vi.fn(() => true),
}));
vi.mock('@/hooks/usePersonalizationAccess', () => ({
  usePersonalizationAccess: () => access,
}));
vi.mock('./SessionPreview', () => ({
  SessionPreview: ({
    onSaveAsPlan,
    saveLocked,
  }: {
    onSaveAsPlan: () => void;
    saveLocked?: boolean;
  }) => (
    <button
      tabIndex={0}
      type="button"
      onClick={onSaveAsPlan}
      data-save-locked={saveLocked ? '' : undefined}
    >
      Save session
    </button>
  ),
}));

// A track exposing one category the generator accepts ('arrays' is in
// COURSE_GROUP_ORDER) and one it drops ('admin-custom' is not).
vi.mock('@/content/taxonomy', () => ({
  CATEGORY_UNLOCK_EDGES: [],
  getContentTracks: () => [
    { id: 'track', title: 'Track', summary: '', icon: '', categoryIds: ['arrays', 'admin-custom'] },
  ],
  getCategoriesForTrack: () => [
    { id: 'arrays', title: 'Arrays', sources: [] },
    { id: 'admin-custom', title: 'Admin Custom', sources: [] },
  ],
  getCategoryById: (id: string) => ({ id, title: id }),
}));

vi.mock('@/content/catalogLive', () => ({
  useCatalog: () => ({ catalog: { getItem: () => undefined } }),
}));

vi.mock('@/content/difficultyTint', () => ({
  DIFFICULTY_TINT: { Easy: '#0a0', Medium: '#aa0', Hard: '#a00' },
}));

const sessionApi: SessionBuilderApi = {
  phase: 'idle',
  budget: 30,
  setBudget: vi.fn(),
  focus: [],
  toggleFocus: vi.fn(),
  clearFocus: vi.fn(),
  draft: null,
  error: null,
  errorKind: null,
  source: 'api',
  generate: vi.fn(),
  regenerate: vi.fn(),
  startNow: vi.fn(),
  saveAsPlan: vi.fn(),
  reset: vi.fn(),
};

vi.mock('./useSessionBuilder', () => ({
  useSessionBuilder: () => sessionApi,
  SESSION_BUDGET_PRESETS: [15, 30, 45, 60, 90],
  SESSION_BUDGET_STEP: 5,
}));

import { SessionBuilder } from './SessionBuilder';

describe('SessionBuilder focus chips', () => {
  beforeEach(() => {
    sessionApi.phase = 'idle';
    sessionApi.draft = null;
    Object.assign(access, {
      canMark: true,
      canSave: true,
      savesToAccount: true,
      pending: false,
      planUnresolved: false,
    });
    access.requireAccount.mockReset();
    access.requireAccount.mockReturnValue(true);
    vi.mocked(sessionApi.saveAsPlan).mockClear();
  });

  it('saves a Free session as a plan in this browser without asking for Pro', () => {
    sessionApi.phase = 'preview';
    sessionApi.draft = { items: [{ itemId: 'two-sum' }] } as SessionBuilderApi['draft'];
    Object.assign(access, { canMark: false, canSave: true, savesToAccount: false });
    access.requireAccount.mockReturnValue(false);
    render(<SessionBuilder />);

    const save = screen.getByRole('button', { name: 'Save session' });
    expect(save.hasAttribute('data-save-locked')).toBe(false);
    fireEvent.click(save);
    expect(access.requireAccount).not.toHaveBeenCalled();
    expect(sessionApi.saveAsPlan).toHaveBeenCalledOnce();
  });

  it('saves nothing and pins no Pro lock while identity is unsettled or read-only', () => {
    sessionApi.phase = 'preview';
    sessionApi.draft = { items: [{ itemId: 'two-sum' }] } as SessionBuilderApi['draft'];
    Object.assign(access, { canMark: false, canSave: false, savesToAccount: false });
    for (const pending of [true, false]) {
      Object.assign(access, { pending, planUnresolved: pending });
      const { unmount } = render(<SessionBuilder />);
      const save = screen.getByRole('button', { name: 'Save session' });
      expect(save.hasAttribute('data-save-locked')).toBe(false);
      fireEvent.click(save);
      unmount();
    }
    expect(access.requireAccount).not.toHaveBeenCalled();
    expect(sessionApi.saveAsPlan).not.toHaveBeenCalled();
  });

  it('contains the session picture in the hero so the stopwatch is not sliced', () => {
    const { container } = render(<SessionBuilder />);
    const svg = container.querySelector('.plans-hub__hero-art svg');
    expect(svg?.getAttribute('preserveAspectRatio')).toBe('xMidYMid meet');
  });

  it('offers only focus categories the generator accepts (COURSE_GROUP_ORDER)', () => {
    render(<SessionBuilder />);
    fireEvent.click(screen.getByRole('button', { name: /focus/i }));

    // 'arrays' is a real course group → offered.
    expect(screen.getByRole('button', { name: 'Arrays' })).toBeTruthy();
    // 'admin-custom' is not a course group → the generator would drop it, so
    // the chip must never be offered.
    expect(screen.queryByRole('button', { name: 'Admin Custom' })).toBeNull();
  });
});
