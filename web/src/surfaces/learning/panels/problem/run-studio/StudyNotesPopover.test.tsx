/**
 * @vitest-environment happy-dom
 */
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';

const access = vi.hoisted(() => ({
  canMark: false,
  canSave: true,
  savesToAccount: false,
  needsSignIn: false,
  pending: false,
  planUnresolved: false,
  requireAccount: vi.fn(() => false),
}));

vi.mock('@/surfaces/learning/learn/marks/useProblemMarksAccount', async (importOriginal) => ({
  ...(await importOriginal<
    typeof import('@/surfaces/learning/learn/marks/useProblemMarksAccount')
  >()),
  usePersonalizationAccess: () => access,
}));
vi.mock('@/hooks/usePersonalizationAccess', () => ({
  usePersonalizationAccess: () => access,
}));

vi.mock('@/store/persistence/notes', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/store/persistence/notes')>()),
  getItemNote: () => '',
  setItemNote: vi.fn(),
  subscribeItemNote: () => () => {},
  useNoteStaysOnDevice: () => false,
}));

import { setItemNote } from '@/store/persistence/notes';
import { StudyNotesPopover } from './StudyNotesPopover';

describe('StudyNotesPopover trigger lock', () => {
  beforeEach(() => {
    Object.assign(access, {
      canMark: false,
      canSave: true,
      savesToAccount: false,
      needsSignIn: false,
      pending: false,
      planUnresolved: false,
    });
    access.requireAccount.mockClear();
    vi.mocked(setItemNote).mockClear();
  });

  it('opens unlocked for a Free account, keeps the note in this browser, and offers the account quietly', () => {
    render(<StudyNotesPopover itemId="two-sum" />);

    const trigger = screen.getByRole('button', { name: 'Study notes' });
    expect(trigger.querySelector('svg.lucide-notebook-pen')).not.toBeNull();
    expect(trigger.querySelector('[data-pro-lock]')).toBeNull();
    fireEvent.click(trigger);
    expect(access.requireAccount).not.toHaveBeenCalled();
    expect(trigger.getAttribute('aria-expanded')).toBe('true');

    fireEvent.change(screen.getByRole('textbox', { name: 'Study notes for this problem' }), {
      target: { value: 'Two pointers from both ends' },
    });
    expect(setItemNote).toHaveBeenCalledWith('two-sum', 'Two pointers from both ends');
    expect(screen.getByText('Saved in this browser, not in your account.')).toBeTruthy();
    fireEvent.click(
      screen.getByRole('button', { name: 'Get Pro to save study notes to your account' }),
    );
    expect(access.requireAccount).toHaveBeenCalledTimes(1);
  });

  it('withholds the note and any upsell while the identity is unsettled', () => {
    Object.assign(access, { canSave: false, pending: true, planUnresolved: true });
    render(<StudyNotesPopover itemId="two-sum" />);
    fireEvent.click(screen.getByRole('button', { name: 'Study notes' }));
    expect(screen.getByRole('status').textContent).toMatch(
      /until learning access can be verified/i,
    );
    expect(screen.queryByRole('textbox', { name: 'Study notes for this problem' })).toBeNull();
    expect(screen.queryByRole('note')).toBeNull();
  });

  it('never flashes the lock while the plan is unresolved', () => {
    access.planUnresolved = true;
    render(<StudyNotesPopover itemId="two-sum" />);
    const trigger = screen.getByRole('button', { name: 'Study notes' });
    expect(trigger.querySelector('[data-pro-lock]')).toBeNull();
  });

  it('shows no lock or hint to a viewer whose notes reach the account', () => {
    Object.assign(access, { canMark: true, savesToAccount: true });
    render(<StudyNotesPopover itemId="two-sum" />);
    const trigger = screen.getByRole('button', { name: 'Study notes' });
    expect(trigger.querySelector('[data-pro-lock]')).toBeNull();
    fireEvent.click(trigger);
    expect(screen.getByRole('textbox', { name: 'Study notes for this problem' })).toBeTruthy();
    expect(screen.queryByRole('note')).toBeNull();
  });
});
