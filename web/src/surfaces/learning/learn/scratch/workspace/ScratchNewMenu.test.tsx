// @vitest-environment happy-dom

import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { resetTemplateLibrariesForTests, templateLibrary } from '@/lib/templates';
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

describe('ScratchNewMenu template gallery', () => {
  // Loaded on demand; a cold import on a busy machine outlasts the default wait.
  beforeAll(async () => {
    await import('../templates/ScratchTemplateGallery');
  }, 60_000);

  beforeEach(() => {
    localStorage.clear();
    resetMultiScratchesForTests();
    resetTemplateLibrariesForTests();
    Object.assign(access, {
      canSave: true,
      needsSignIn: false,
      pending: false,
      planUnresolved: false,
    });
    access.requireAccount.mockClear();
  });

  async function openGallery() {
    openMenu();
    fireEvent.click(screen.getByRole('button', { name: /^Browse all templates/ }));
    return screen.findByRole('dialog', { name: 'Pad templates' });
  }

  it('offers the gallery once, last, on every tab, in a footer that does not scroll away', () => {
    openMenu();
    const menu = screen.getByRole('dialog', { name: 'New scratch' });
    for (const tab of ['Blank', 'Reference', '25 Interview Stubs']) {
      fireEvent.click(within(menu).getByRole('button', { name: tab }));
      const browse = within(menu).getByRole('button', { name: /^Browse all templates/ });
      expect(within(menu).getAllByRole('button').at(-1)).toBe(browse);
      expect(browse.parentElement?.className).toMatch(/\bsticky\b/);
      expect(browse.parentElement?.parentElement).toBe(menu);
    }
    expect(menu.style.maxHeight).toMatch(/100dvh/);
  });

  it('fills a note and opens it as a new pad beside the others', async () => {
    const gallery = await openGallery();
    const before = getMultiScratches().length;
    fireEvent.click(within(gallery).getByRole('button', { name: /^Problem write-up/ }));
    fireEvent.click(screen.getByRole('button', { name: 'Create note' }));
    expect(document.activeElement).toBe(screen.getByRole('textbox', { name: /^Problem/ }));
    expect(getMultiScratches()).toHaveLength(before);

    fireEvent.change(screen.getByRole('textbox', { name: /^Problem/ }), {
      target: { value: 'Two Sum' },
    });
    fireEvent.change(screen.getByLabelText(/^Pattern/, { selector: 'input' }), {
      target: { value: 'Hash map' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Create note' }));
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(getMultiScratches()).toHaveLength(before + 1);
    const made = getMultiScratches().find((item) => item.title === 'Two Sum');
    expect(made?.noteFormat).toBe('blocks');
    expect(plainTextFromNoteBlocks(made!.content)).toMatch(/The sign that points to Hash map/);
  });

  it('opens a drawn board in one press', async () => {
    const gallery = await openGallery();
    fireEvent.click(within(gallery).getByRole('button', { name: /^Recursion tree/ }));
    const made = getMultiScratches().find((item) => item.title === 'Recursion tree');
    expect(made?.type).toBe('whiteboard');
    expect(JSON.parse(made!.content).sysElements).toHaveLength(11);
  });

  it('asks for an account before it makes a locked note', async () => {
    access.canSave = false;
    const gallery = await openGallery();
    const before = getMultiScratches().length;
    fireEvent.click(within(gallery).getByRole('button', { name: /^Weekly review/ }));
    expect(access.requireAccount).toHaveBeenCalledOnce();
    expect(getMultiScratches()).toHaveLength(before);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('lists a saved pad under Yours', async () => {
    templateLibrary('learn', 'scratch').save({
      title: 'My runner',
      category: 'code',
      payload: {
        type: 'code',
        codeLang: 'go',
        title: 'Runner',
        tags: [],
        content: 'package main // {{kept}}',
      },
    });
    const gallery = await openGallery();
    fireEvent.click(within(gallery).getByRole('button', { name: /^Yours/ }));
    fireEvent.click(within(gallery).getByRole('button', { name: /^My runner/ }));
    const made = getMultiScratches().find((item) => item.title === 'Runner');
    expect(made).toMatchObject({ codeLang: 'go', content: 'package main // {{kept}}' });
  });
});
