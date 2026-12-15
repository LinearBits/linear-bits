// @vitest-environment happy-dom

import { beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen } from '@testing-library/react';
import {
  getMultiScratches,
  getVisitScratchNote,
  resetMultiScratchesForTests,
} from '@/store/persistence/multiScratchStore';
import { plainTextFromNoteBlocks } from '@/store/persistence/scratchNoteBlocks';
import { ScratchNewMenu } from './ScratchNewMenu';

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

function openMenu() {
  render(<ScratchNewMenu onImport={vi.fn()} onToast={vi.fn()} />);
  fireEvent.click(screen.getByRole('button', { name: 'New scratch' }));
}

describe('ScratchNewMenu Pro locks', () => {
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

  it('shows no lock on notes or note templates for a Free account', () => {
    openMenu();
    const note = screen.getByRole('button', { name: /^Note/ });
    expect(note.querySelector('.lucide-file-text')).toBeTruthy();
    expect(note.querySelector('[data-pro-lock]')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Reference' }));
    expect(screen.queryAllByRole('button', { name: /\(locked\)/ })).toHaveLength(0);
  });

  it('creates a Free account note and note template in this browser without asking for Pro', () => {
    openMenu();
    fireEvent.click(screen.getByRole('button', { name: /^Note/ }));
    const note = getMultiScratches().find((item) => item.title === 'New Note');
    expect(note?.noteFormat).toBe('blocks');
    expect(getVisitScratchNote(note!.id)).toBe('');

    fireEvent.click(screen.getByRole('button', { name: 'New scratch' }));
    fireEvent.click(screen.getByRole('button', { name: 'Reference' }));
    fireEvent.click(screen.getByRole('button', { name: /^Complexity & Math Notes/ }));
    const template = getMultiScratches().find((item) => item.title === 'Complexity & Math Notes');
    expect(template?.content).toContain('Common Big-O Runtimes');
    expect(access.requireAccount).not.toHaveBeenCalled();
  });

  it('creates a browser-local note for guests without opening signup', () => {
    access.needsSignIn = true;
    openMenu();
    fireEvent.click(screen.getByRole('button', { name: /^Note/ }));
    expect(getMultiScratches().find((note) => note.title === 'New Note')?.noteFormat).toBe(
      'blocks',
    );
    expect(access.requireAccount).not.toHaveBeenCalled();
  });

  it('keeps a new note for this visit only and shows no lock while identity is settling', () => {
    Object.assign(access, { canSave: false, pending: true, planUnresolved: true });
    openMenu();
    expect(
      screen.getByRole('button', { name: /^Note/ }).querySelector('[data-pro-lock]'),
    ).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /^Note/ }));
    const note = getMultiScratches().find((item) => item.title === 'New Note');
    expect(plainTextFromNoteBlocks(note!.content)).toBe('');
    expect(getVisitScratchNote(note!.id)).not.toBe('');
    expect(access.requireAccount).not.toHaveBeenCalled();
  });
});
