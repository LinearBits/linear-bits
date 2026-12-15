// @vitest-environment happy-dom

import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { setBookmarks } from '@/store/persistence/bookmarks';
import { addItemTag, resetProblemTagsForTests } from '@/store/persistence/problemTags';
import { clearItemNote, notesSnapshot, setItemNote } from '@/store/persistence/notes';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { ScratchPadCard } from './ScratchPadCard';

const mockAuth = {
  configured: true,
  loading: false,
  authUnavailable: false,
  isAnonymous: false,
  plan: 'free',
};

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => ({
    configured: mockAuth.configured,
    loading: mockAuth.loading,
    authUnavailable: mockAuth.authUnavailable,
    isAnonymous: mockAuth.isAnonymous,
    profile: mockAuth.isAnonymous
      ? null
      : {
          id: 'learner-1',
          plan_id: mockAuth.plan,
          subscription_status: mockAuth.plan === 'pro' ? 'active' : 'none',
        },
  }),
}));

const enterScratch = vi.fn();
vi.mock('@/store/workspace', () => ({
  useOptionalWorkspaceNavigation: () => ({ enterScratch }),
  useWorkspaceNavigation: () => ({ enterScratch }),
}));

const flags = vi.hoisted(() => ({ off: new Set<string>() }));
vi.mock('@/platform/config/useSiteConfigFeatures', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/platform/config/useSiteConfigFeatures')>()),
  useFeatureFlag: (key: string) => !flags.off.has(key),
}));

const scratchPlan = vi.hoisted(() => ({ locked: false }));
vi.mock('@/surfaces/learning/learn/premium/featurePlanLock', () => ({
  useFeaturePlanAccess: () => ({
    open: !scratchPlan.locked,
    locked: scratchPlan.locked,
    minPlan: 'pro',
    sessionExpired: false,
  }),
}));

const promptLockedAccess = vi.fn();
vi.mock('@/surfaces/learning/learn/premium/useLockedAccessPrompt', () => ({
  useLockedAccessPrompt: () => ({ promptLockedAccess }),
}));

describe('ScratchPadCard', () => {
  beforeEach(() => {
    localStorage.clear();
    setBookmarks([]);
    resetProblemTagsForTests();
    for (const id of Object.keys(notesSnapshot().notes)) clearItemNote(id);
    enterScratch.mockClear();
    mockAuth.configured = true;
    mockAuth.authUnavailable = false;
    mockAuth.isAnonymous = false;
    mockAuth.loading = false;
    mockAuth.plan = 'free';
    flags.off.clear();
  });

  it('drops the tile while the scratch flag is off', () => {
    flags.off.add('scratch');
    render(<ScratchPadCard />);
    expect(screen.queryByRole('button', { name: /open my scratch pad/i })).toBeNull();
    expect(screen.queryByText('My Scratch')).toBeNull();
  });

  it('opens the scratch pad for a signed-in learner', () => {
    fireEvent.click(render(<ScratchPadCard />).getByRole('button', { name: /see my scratch/i }));
    expect(enterScratch).toHaveBeenCalledTimes(1);
  });

  it('opens the pad without a Pro lock on every plan', () => {
    scratchPlan.locked = true;
    try {
      const button = render(<ScratchPadCard />).getByRole('button', { name: /see my scratch/i });
      expect(button.querySelector('[data-pro-lock]')).toBeNull();
      fireEvent.click(button);
      expect(enterScratch).toHaveBeenCalledTimes(1);
    } finally {
      scratchPlan.locked = false;
    }
  });

  it('opens the scratch pad for a settled guest', () => {
    mockAuth.isAnonymous = true;
    render(<ScratchPadCard />);

    expect(screen.queryByText(/Sign in free to open your pad/)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /see my scratch/i }));
    expect(promptLockedAccess).not.toHaveBeenCalled();
    expect(enterScratch).toHaveBeenCalledTimes(1);
  });

  it('advertises live counts', () => {
    const { rerender } = render(<ScratchPadCard />);

    setBookmarks(['two-sum-sorted']);
    addItemTag('binary-search', 'tricky');
    rerender(<ScratchPadCard />);
    expect(screen.getByText('1 saved')).toBeTruthy();
    expect(screen.getByText('1 tag')).toBeTruthy();
    expect(screen.getByText('0 notes')).toBeTruthy();
  });

  it('counts the notes this browser keeps for a Free account and for a guest', () => {
    // Notes save in this browser on every plan; sign-out sets an account's copy
    // aside, so a guest only ever counts its own.
    setBookmarks(['two-sum-sorted']);
    setItemNote('two-sum-sorted', 'Private note');
    const { rerender } = render(<ScratchPadCard />);
    expect(screen.getByText('1 note')).toBeTruthy();

    mockAuth.isAnonymous = true;
    rerender(<ScratchPadCard />);
    expect(screen.getByText('1 note')).toBeTruthy();
  });

  it('holds all account counts while identity is resolving or unavailable', () => {
    setBookmarks(['two-sum-sorted']);
    addItemTag('binary-search', 'tricky');
    setItemNote('two-sum-sorted', 'Private note');
    mockAuth.loading = true;
    const { rerender } = render(<ScratchPadCard />);
    expect(screen.getByText(/checking your account/i)).toBeTruthy();
    expect(screen.queryByText('1 saved')).toBeNull();
    expect(screen.queryByText('1 tag')).toBeNull();
    expect(screen.queryByText('1 note')).toBeNull();

    mockAuth.loading = false;
    mockAuth.configured = false;
    localStorage.setItem(STORAGE_KEYS.AUTH_SIGNED_IN_HINT, '1');
    rerender(<ScratchPadCard />);
    expect(screen.getByText(/checking your account/i)).toBeTruthy();
    expect(screen.queryByText('1 saved')).toBeNull();
  });
});
