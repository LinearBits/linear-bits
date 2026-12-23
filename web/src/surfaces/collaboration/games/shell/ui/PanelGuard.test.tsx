/** @vitest-environment happy-dom */
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { writeStorageText } from '../../store/persistence';
import { GamesLocaleProvider } from '../locale';
import { GAME_LOCALE_KEY } from '../locale/types';
import { ArcadePanelBoundary } from './PanelGuard';

vi.mock('../net/useGameRoom', () => ({
  useGameRoom: () => ({ sharedState: null, role: null, publishState: vi.fn() }),
}));

const board = vi.hoisted(() => ({ crash: true }));

function Board() {
  if (board.crash) throw new Error('board failed');
  return (
    <button tabIndex={0} type="button">
      Board control
    </button>
  );
}

const COPY = {
  en: { title: 'Could not show the board.', hint: 'The rest still works.' },
  ar: { title: 'تعذّر عرض اللوحة.', hint: 'الباقي ما زال يعمل.' },
};

describe('ArcadePanelBoundary', () => {
  afterEach(() => {
    cleanup();
    localStorage.clear();
    board.crash = true;
  });

  it('contains the crash without taking focus from the page, then lands focus back in the panel after Try again', async () => {
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render(
      <GamesLocaleProvider>
        <section>
          <ArcadePanelBoundary what="the board" copy={COPY}>
            <Board />
          </ArcadePanelBoundary>
        </section>
      </GamesLocaleProvider>,
    );
    error.mockRestore();

    expect(screen.getByRole('alert').textContent).toContain('Could not show the board.');
    const retry = screen.getByRole('button', { name: 'Try again' });
    expect(document.activeElement).toBe(document.body);

    retry.focus();
    board.crash = false;
    fireEvent.click(retry);
    await act(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));

    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Board control' }));
  });

  it('moves focus to Try again when a crash takes the focused control', () => {
    board.crash = false;
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const ui = () => (
      <GamesLocaleProvider>
        <section>
          <ArcadePanelBoundary what="the board" copy={COPY}>
            <Board />
          </ArcadePanelBoundary>
        </section>
      </GamesLocaleProvider>
    );
    const { rerender } = render(ui());
    screen.getByRole('button', { name: 'Board control' }).focus();

    board.crash = true;
    rerender(ui());
    error.mockRestore();

    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Try again' }));
  });

  it('leaves focus on the page when the panel crashes under a shortcut pressed from the page', () => {
    board.crash = false;
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    const ui = () => (
      <GamesLocaleProvider>
        <section>
          <ArcadePanelBoundary what="the board" copy={COPY}>
            <Board />
          </ArcadePanelBoundary>
        </section>
      </GamesLocaleProvider>
    );
    const { rerender } = render(ui());
    expect(document.activeElement).toBe(document.body);

    board.crash = true;
    rerender(ui());
    error.mockRestore();

    expect(screen.getByRole('alert').textContent).toContain('Could not show the board.');
    expect(document.activeElement).toBe(document.body);
  });

  it('speaks the arcade language', () => {
    writeStorageText(GAME_LOCALE_KEY, 'ar');
    const error = vi.spyOn(console, 'error').mockImplementation(() => undefined);
    render(
      <GamesLocaleProvider>
        <ArcadePanelBoundary what="the board" copy={COPY}>
          <Board />
        </ArcadePanelBoundary>
      </GamesLocaleProvider>,
    );
    error.mockRestore();

    expect(screen.getByRole('alert').textContent).toContain('تعذّر عرض اللوحة.');
    expect(screen.getByRole('alert').textContent).toContain('الباقي ما زال يعمل.');
    expect(screen.getByRole('button', { name: 'حاول مرة أخرى' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  });
});
