/**
 * @vitest-environment happy-dom
 */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import {
  getDojoDialogState,
  openDojo,
  resetDojoDialogForTests,
} from '@/store/dojo/dojoDialogStore';
import { DojoShellProvider } from '@/store/dojo/dojoShell';
import { writeVimProgress } from '@/store/vim/vimProgress';
import { VIM_LEVELS } from './engine/levels';

vi.mock('@/shell/AppHeaderContext', () => ({
  useAppHeader: () => undefined,
  AppHeaderActions: () => null,
}));

vi.mock('@/store/workspace/useWorkspace', () => ({
  useWorkspaceAppearance: () => ({ setTheme: vi.fn() }),
}));

vi.mock('@/store/workspace/workspace', () => ({
  applyStoredAppearanceBeforePaint: vi.fn(),
  normalizeTheme: (t: string) => t,
  readStorageDefaults: () => ({ theme: 'light' }),
}));

const canvasRenders = vi.hoisted(() => ({ count: 0 }));

vi.mock('./canvas/VimDojoCanvas', () => ({
  VimDojoCanvas: () => {
    canvasRenders.count += 1;
    return <div data-testid="vim-dojo-canvas" />;
  },
}));

import { VimDojoPage } from './VimDojoPage';

describe('VimDojoPage', () => {
  beforeEach(() => {
    resetDojoDialogForTests();
    canvasRenders.count = 0;
    writeVimProgress({ levels: {} });
    window.history.replaceState(null, '', '/learn/dojo#g/vim');
    document.title = 'Before Vim';
    Object.defineProperty(window, 'innerWidth', { configurable: true, value: 1440 });
  });

  afterEach(() => cleanup());

  it('plays in the arena with the level’s keys on screen', async () => {
    render(
      <DojoShellProvider>
        <div style={{ width: 960, height: 720 }}>
          <VimDojoPage />
        </div>
      </DojoShellProvider>,
    );

    expect(await screen.findByTestId('vim-dojo-canvas')).toBeTruthy();
    expect(document.querySelector('.dojo-arena[data-variant="canvas"]')).toBeTruthy();
    expect(document.querySelector('.dojo-frame')).toBeNull();
    const keys = screen.getByRole('group', { name: 'Controls — press the key or click it' });
    expect(keys.querySelectorAll('.dojo-arena__cap')).toHaveLength(6);
    expect(screen.getByRole('button', { name: /^h — move left/ })).toBeTruthy();
    expect(screen.getByText(/^New keys: h \(move left\)/)).toBeTruthy();
    expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
    expect(screen.getByRole('heading', { level: 1 }).textContent).toBe('Vim Dojo — First steps');
  });

  it('shows persisted stars for a completion restored without local move history', async () => {
    writeVimProgress({
      levels: { 'basic-01': { completed: true, bestMoves: null, stars: 1 } },
    });

    render(
      <DojoShellProvider>
        <VimDojoPage />
      </DojoShellProvider>,
    );

    await screen.findByTestId('vim-dojo-canvas');
    expect(document.querySelector('.dojo-arena__star-total')?.textContent).toBe(
      `1/${VIM_LEVELS.length * 3}`,
    );
  });

  it('keeps dialog level changes in the dialog store without navigating the page', async () => {
    writeVimProgress({
      levels: { 'basic-01': { completed: true, bestMoves: 4, stars: 3 } },
    });
    window.history.replaceState(null, '', '/learn/studio?page=gallery#data-structures');
    openDojo({ gameId: 'vim', levelId: 'basic-02' });

    render(
      <DojoShellProvider>
        <VimDojoPage />
      </DojoShellProvider>,
    );

    expect(
      await screen.findByRole('region', { name: /Level 2 of \d+: The corridor/ }),
    ).toBeTruthy();
    expect(window.location.href).toContain('/learn/studio?page=gallery#data-structures');

    fireEvent.click(screen.getByRole('button', { name: /^Level 1: Survive · First steps/ }));

    expect(getDojoDialogState()).toMatchObject({
      open: true,
      gameId: 'vim',
      levelId: 'basic-01',
    });
    expect(window.location.href).toContain('/learn/studio?page=gallery#data-structures');
  });

  it('cancels a pending find on Escape instead of letting the dialog close the Dojo', async () => {
    const cleared = ['basic-01', 'basic-02', 'words-01', 'words-02', 'line-01', 'line-02'];
    writeVimProgress({
      levels: Object.fromEntries(
        cleared.map((id) => [id, { completed: true, bestMoves: 1, stars: 3 }]),
      ),
    });
    openDojo({ gameId: 'vim', levelId: 'find-01' });
    // Stands in for the dialog's focus trap, which answers Escape on document.
    const closeDialog = vi.fn();
    const trap = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopImmediatePropagation();
      closeDialog();
    };
    document.addEventListener('keydown', trap);

    try {
      render(
        <DojoShellProvider>
          <VimDojoPage />
        </DojoShellProvider>,
      );
      await screen.findByTestId('vim-dojo-canvas');

      fireEvent.keyDown(document.body, { key: 'f' });
      expect(screen.getByRole('button', { name: /^esc — cancel the find/ })).toBeTruthy();

      fireEvent.keyDown(document.body, { key: 'Escape' });
      expect(closeDialog).not.toHaveBeenCalled();
      expect(screen.queryByRole('button', { name: /^esc — cancel the find/ })).toBeNull();
      expect(screen.getByRole('button', { name: /^f — / })).toBeTruthy();

      // Nothing pending: Escape is the dialog's again.
      fireEvent.keyDown(document.body, { key: 'Escape' });
      expect(closeDialog).toHaveBeenCalledOnce();
    } finally {
      document.removeEventListener('keydown', trap);
    }
  });

  it('reads a Caps Lock capital as the lowercase motion it was typed as', async () => {
    render(
      <DojoShellProvider>
        <VimDojoPage />
      </DojoShellProvider>,
    );
    await screen.findByTestId('vim-dojo-canvas');
    const capsLocked = (key: string) => {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      Object.defineProperty(event, 'getModifierState', {
        value: (modifier: string) => modifier === 'CapsLock',
      });
      return event;
    };

    // basic-01: j then l reaches the star.
    fireEvent(document.body, capsLocked('J'));
    expect(document.querySelector('.dojo-arena__moves-count')?.textContent).toBe('1');
    fireEvent(document.body, capsLocked('L'));
    expect(await screen.findByRole('dialog', { name: 'Level complete' })).toBeTruthy();
  });

  it('plays from the controller without re-rendering the canvas per keystroke', async () => {
    render(
      <DojoShellProvider>
        <VimDojoPage />
      </DojoShellProvider>,
    );
    const press = (key: string) =>
      fireEvent.click(screen.getByRole('button', { name: new RegExp(`^${key} — `) }));

    await screen.findByTestId('vim-dojo-canvas');
    const rendersBefore = canvasRenders.count;

    // basic-01: left, back to the start, into the top wall, one step down, then the star.
    press('h');
    press('l');
    press('k');
    press('j');
    expect(document.querySelector('.dojo-arena__moves-count')?.textContent).toBe('3');
    press('l');

    expect(await screen.findByRole('dialog', { name: 'Level complete' })).toBeTruthy();
    expect(canvasRenders.count).toBe(rendersBefore);
  });
});
