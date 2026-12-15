// @vitest-environment happy-dom

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import {
  createScratch,
  getMultiScratches,
  resetMultiScratchesForTests,
  setColumnScratch,
  type ScratchItem,
} from '@/store/persistence/multiScratchStore';
import type { ScratchMarks } from '../views/useScratchMarks';
import { ScratchWorkspaceBar } from './ScratchWorkspaceBar';
import { ScratchWorkspaceProvider, type ScratchWorkspaceActions } from './scratchWorkspaceContext';

const access = vi.hoisted(() => ({
  canMark: false,
  canSave: true,
  savesToAccount: false,
  needsSignIn: false,
  pending: false,
  planUnresolved: false,
  requireAccount: vi.fn(() => false),
}));
vi.mock('@/surfaces/learning/learn/marks/useProblemMarksAccount', () => ({
  usePersonalizationAccess: () => access,
}));

const actions: ScratchWorkspaceActions = {
  variant: 'page',
  accountSyncReady: true,
  setNotesQuery: vi.fn(),
  setFocusedPane: vi.fn(),
  openTab: vi.fn(),
  openTabToSide: vi.fn(),
  openProblem: vi.fn(),
  openRoom: vi.fn(),
  browse: vi.fn(),
  jumpToNote: vi.fn(),
  showToast: vi.fn(),
  openImport: vi.fn(),
};

function renderBarFor(pad: ScratchItem) {
  setColumnScratch(0, pad.id);
  return render(
    <ScratchWorkspaceProvider
      actions={actions}
      marks={{} as ScratchMarks}
      focusedPane={0}
      notesQuery=""
    >
      <ScratchWorkspaceBar navId="nav" navOpen={false} compact={false} onToggleNav={vi.fn()} />
    </ScratchWorkspaceProvider>,
  );
}

describe('ScratchWorkspaceBar Pro locks', () => {
  beforeEach(() => {
    localStorage.clear();
    resetMultiScratchesForTests();
    Object.assign(access, {
      canMark: false,
      canSave: true,
      savesToAccount: false,
      needsSignIn: false,
      pending: false,
      planUnresolved: false,
    });
    access.requireAccount.mockClear();
  });

  it('lets a Free account duplicate a note kept in this browser, with no lock', () => {
    renderBarFor(createScratch({ type: 'markdown', title: 'Note' }));
    const before = getMultiScratches().length;
    const duplicate = screen.getByRole('button', { name: 'Duplicate scratch' });
    expect(duplicate.querySelector('.lucide-copy')).toBeTruthy();
    expect(duplicate.querySelector('[data-pro-lock]')).toBeNull();
    fireEvent.click(duplicate);
    expect(getMultiScratches()).toHaveLength(before + 1);
    expect(access.requireAccount).not.toHaveBeenCalled();
  });

  it('shows Export backup without a lock for a Free account', () => {
    renderBarFor(createScratch({ type: 'code', title: 'Code' }));
    fireEvent.click(screen.getByRole('button', { name: 'More scratch options' }));
    const exportItem = screen.getByRole('menuitem', {
      name: 'Export all scratches as backup JSON',
    });
    expect(exportItem.querySelector('.lucide-download')).toBeTruthy();
    expect(exportItem.querySelector('[data-pro-lock]')).toBeNull();
  });

  it('shows Export backup without a lock for a Pro account', () => {
    Object.assign(access, { canMark: true, savesToAccount: true });
    renderBarFor(createScratch({ type: 'code', title: 'Code' }));
    fireEvent.click(screen.getByRole('button', { name: 'More scratch options' }));
    expect(
      screen
        .getByRole('menuitem', { name: 'Export all scratches as backup JSON' })
        .querySelector('[data-pro-lock]'),
    ).toBeNull();
  });

  it('lets guests duplicate and back up browser-local scratch notes', () => {
    access.needsSignIn = true;
    renderBarFor(createScratch({ type: 'markdown', title: 'Guest note' }));
    fireEvent.click(screen.getByRole('button', { name: 'Duplicate scratch' }));
    fireEvent.click(screen.getByRole('button', { name: 'More scratch options' }));
    expect(
      screen.getByRole('menuitem', { name: 'Export all scratches as backup JSON' }),
    ).toBeTruthy();
    expect(access.requireAccount).not.toHaveBeenCalled();
  });

  it('copies no note and shows no lock while identity is settling', () => {
    Object.assign(access, { canSave: false, pending: true, planUnresolved: true });
    renderBarFor(createScratch({ type: 'markdown', title: 'Note' }));
    const before = getMultiScratches().length;
    const duplicate = screen.getByRole('button', { name: 'Duplicate scratch' });
    expect(duplicate.querySelector('[data-pro-lock]')).toBeNull();
    fireEvent.click(duplicate);
    expect(getMultiScratches()).toHaveLength(before);
  });
});
