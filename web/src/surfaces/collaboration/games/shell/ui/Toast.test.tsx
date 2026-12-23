/** @vitest-environment happy-dom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { writeStorageText } from '../../store/persistence';
import { GamesLocaleProvider } from '../locale';
import { GAME_LOCALE_KEY } from '../locale/types';
import { ToastProvider, useToast } from './Toast';

vi.mock('../net/useGameRoom', () => ({
  useGameRoom: () => ({ sharedState: null, role: null, publishState: vi.fn() }),
}));

function Pusher() {
  const { push } = useToast();
  return (
    <button tabIndex={0} type="button" onClick={() => push('Room code copied', 'good')}>
      Copy
    </button>
  );
}

function renderToasts() {
  render(
    <GamesLocaleProvider>
      <ToastProvider>
        <Pusher />
      </ToastProvider>
    </GamesLocaleProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Copy' }));
}

describe('ToastProvider', () => {
  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  it('dismisses a toast with its own button', () => {
    renderToasts();
    const notice = screen.getByText('Room code copied');
    expect(notice.closest('.app-toast-stack')).toBeTruthy();
    expect(notice.parentElement?.classList.contains('bg-panel')).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: 'Dismiss notification' }));

    expect(screen.queryByText('Room code copied')).toBeNull();
  });

  it('names the dismiss button in the arcade language', () => {
    writeStorageText(GAME_LOCALE_KEY, 'ar');
    renderToasts();

    expect(screen.getByRole('button', { name: 'إغلاق الإشعار' })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Dismiss notification' })).toBeNull();
  });
});
