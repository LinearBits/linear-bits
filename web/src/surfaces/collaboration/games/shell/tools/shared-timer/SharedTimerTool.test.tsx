/** @vitest-environment happy-dom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { usePageShortcuts } from '@linearbits/sdk/ui';
import { GamesLocaleProvider } from '../../locale';
import { SharedTimerTool } from './SharedTimerTool';

const room = vi.hoisted(() => ({
  sharedState: { tool: 'shared-timer' } as Record<string, unknown> | null,
  role: 'host' as string | null,
  publishState: vi.fn(),
}));

vi.mock('../../net/useGameRoom', () => ({ useGameRoom: () => room }));

function PageShortcuts() {
  const keys = usePageShortcuts();
  return (
    <ul aria-label="On this page">
      {keys.map(({ key, label }) => (
        <li key={key}>{`${key}: ${label}`}</li>
      ))}
    </ul>
  );
}

function renderTimer() {
  return render(
    <GamesLocaleProvider>
      <SharedTimerTool />
      <PageShortcuts />
    </GamesLocaleProvider>,
  );
}

describe('SharedTimerTool', () => {
  beforeEach(() => {
    room.sharedState = { tool: 'shared-timer', locale: 'en' };
    room.role = 'host';
    room.publishState.mockReset();
  });

  afterEach(() => {
    cleanup();
    localStorage.clear();
  });

  it('gives the host the presets and starts the picked one for the room', () => {
    renderTimer();

    expect(screen.getByRole('heading', { name: 'One countdown for the whole room' })).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: '3:00' }));

    expect(room.publishState).toHaveBeenCalledWith(
      expect.objectContaining({ tool: 'shared-timer', timerDurationSec: 180 }),
    );
  });

  it('starts the last duration with T and marks the control that T runs', () => {
    renderTimer();

    expect(screen.getByRole('button', { name: '1:00' }).getAttribute('aria-keyshortcuts')).toBe(
      'T',
    );
    expect(screen.getByRole('list', { name: 'On this page' }).textContent).toBe(
      't: Start / stop timer',
    );
    fireEvent.keyDown(document.body, { key: 't' });

    expect(room.publishState).toHaveBeenCalledWith(
      expect.objectContaining({ timerDurationSec: 60, timerEndsAt: expect.any(Number) }),
    );
  });

  it('stops a running timer with T', () => {
    room.sharedState = {
      tool: 'shared-timer',
      locale: 'en',
      timerEndsAt: Date.now() + 30_000,
      timerDurationSec: 60,
    };
    renderTimer();

    expect(screen.getByRole('button', { name: 'Stop' }).getAttribute('aria-keyshortcuts')).toBe(
      'T',
    );
    fireEvent.keyDown(document.body, { key: 'T' });

    expect(room.publishState).toHaveBeenCalledWith(expect.objectContaining({ timerEndsAt: null }));
  });

  it('shows guests the countdown without controls or shortcuts', () => {
    room.role = 'guest';
    renderTimer();

    expect(screen.getByText('The host controls this timer.')).toBeTruthy();
    expect(screen.queryByRole('button', { name: '1:00' })).toBeNull();
    expect(screen.getByRole('list', { name: 'On this page' }).textContent).toBe('');
    fireEvent.keyDown(document.body, { key: 't' });
    expect(room.publishState).not.toHaveBeenCalled();
  });
});
