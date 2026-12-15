/** @vitest-environment happy-dom */
import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { initialPulseState } from './pulseLogic';

const tool = vi.hoisted(() => ({
  dispatch: vi.fn(),
  state: null as Record<string, unknown> | null,
  roomCode: 'ROOMA',
}));
vi.mock('../toolkitStore', () => ({
  useToolkitTool: () => ({
    state: tool.state ?? {
      ...initialPulseState(),
      checkins: { me: { mood: 4, word: 'calm', name: 'Me', at: 1 } },
    },
    dispatch: tool.dispatch,
    room: {
      solo: false,
      live: true,
      isHost: false,
      role: 'guest',
      selfId: 'me',
      selfName: 'Me',
      peers: [],
      roomCode: tool.roomCode,
    },
  }),
}));

import { TeamPulse } from './TeamPulse';

afterEach(() => {
  cleanup();
  tool.dispatch.mockClear();
  tool.state = null;
  tool.roomCode = 'ROOMA';
  sessionStorage.clear();
});

describe('TeamPulse check-in word', () => {
  it('shows the word already checked in with', () => {
    render(<TeamPulse />);
    expect((screen.getByRole('textbox', { name: 'One word' }) as HTMLInputElement).value).toBe(
      'calm',
    );
  });

  it('lets a learner clear their word', () => {
    render(<TeamPulse />);
    fireEvent.change(screen.getByRole('textbox', { name: 'One word' }), { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: /Update word/ }));
    expect(tool.dispatch).toHaveBeenCalledWith({ type: 'checkin', mood: 4, word: '' });
  });
});

describe('TeamPulse anonymous check-in echo', () => {
  it("does not read another room's check-in for the same round as this one", () => {
    tool.state = { ...initialPulseState(), anonymous: true, checkins: {} };
    render(<TeamPulse />);
    fireEvent.click(screen.getByRole('radio', { name: 'Good' }));
    expect(tool.dispatch).toHaveBeenCalledWith({ type: 'checkin', mood: 4, word: '' });
    expect(screen.getByRole('button', { name: /Clear mine/ })).toBeTruthy();
    cleanup();

    tool.roomCode = 'ROOMB';
    render(<TeamPulse />);
    expect(screen.queryByRole('button', { name: /Clear mine/ })).toBeNull();
    expect(screen.getByRole('radio', { name: 'Good' }).getAttribute('aria-checked')).toBe('false');
  });
});
