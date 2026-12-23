/** @vitest-environment happy-dom */
import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { PageKitProvider } from '@linearbits/sdk/ui';
import { getArcadeStrings } from '../../locale';
import { gamesPageKitHost } from '../../pageKitHost';
import { guardGame } from './GameBoundary';

const { reportCrash, localeState } = vi.hoisted(() => ({
  reportCrash: vi.fn(),
  localeState: { locale: 'en' as 'en' | 'ar' },
}));

vi.mock('@/lib/telemetry/crashReporter', () => ({ reportCrash }));
vi.mock('../../locale', async (importOriginal) => {
  const actual = await importOriginal<typeof import('../../locale')>();
  return {
    ...actual,
    useGamesLocale: () => ({ locale: localeState.locale }),
    useArcadeStrings: () => actual.getArcadeStrings(localeState.locale),
  };
});

afterEach(() => {
  localeState.locale = 'en';
  vi.restoreAllMocks();
  reportCrash.mockClear();
});

describe('guardGame', () => {
  it('keeps a crashing game inside the game area and remounts it on Try again', async () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    let fail = true;
    const Game = () => {
      if (fail) throw new Error('board exploded');
      return (
        <button tabIndex={0} type="button">
          Board ready
        </button>
      );
    };
    const Guarded = guardGame(Game);

    render(
      <PageKitProvider value={gamesPageKitHost}>
        <button tabIndex={0} type="button">
          Change game
        </button>
        <div>
          <Guarded />
        </div>
      </PageKitProvider>,
    );

    expect(screen.getByRole('alert').textContent).toContain('Could not show the game.');
    expect(screen.getByRole('alert').textContent).toContain(
      'The chat and the rest of the room still work.',
    );
    expect(screen.getByRole('button', { name: 'Change game' })).toBeTruthy();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Try again' }));
    expect(reportCrash).toHaveBeenCalledTimes(1);

    fail = false;
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }));
    await act(() => new Promise<void>((resolve) => requestAnimationFrame(() => resolve())));
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Board ready' }));
  });

  it('speaks the room language with the match-crash copy from the arcade locale', () => {
    vi.spyOn(console, 'error').mockImplementation(() => undefined);
    localeState.locale = 'ar';
    const Guarded = guardGame(() => {
      throw new Error('boom');
    });

    render(<Guarded />);

    const ar = getArcadeStrings('ar');
    expect(screen.getByRole('alert').textContent).toContain(ar.room.matchCrashed);
    expect(screen.getByRole('alert').textContent).toContain(ar.room.matchCrashedHint);
    expect(screen.getByRole('button', { name: ar.status.retry })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull();
  });
});
