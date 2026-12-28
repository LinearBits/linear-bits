/** @vitest-environment happy-dom */
import { fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { ChatDock } from './ChatDock';

const { comms } = vi.hoisted(() => ({
  comms: {
    messages: [
      { id: 'm1', fromId: 'guest', name: 'Omar', text: 'Ready when you are' },
      { id: 'm2', fromId: 'guest', name: 'Omar', text: 'Rematch?' },
    ],
    sendChat: vi.fn(),
    sendReaction: vi.fn(),
  },
}));

vi.mock('../locale', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../locale')>()),
  useGamesLocale: () => ({ locale: 'en' }),
}));

vi.mock('../net/useGameRoom', () => ({
  useGameRoom: () => ({ self: { id: 'host', name: 'Hana', role: 'host' } }),
}));

vi.mock('@linearbits/realtime', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@linearbits/realtime')>()),
  useRoomComms: () => comms,
  chatAuthorKey: (peer: { id: string }) => peer.id,
}));

afterEach(() => {
  comms.sendChat.mockClear();
});

describe('ChatDock', () => {
  it('shows the latest message and the unread count in words while folded', () => {
    render(<ChatDock />);

    const toggle = screen.getByRole('button', { name: /Chat/ });
    expect(toggle.getAttribute('aria-expanded')).toBe('false');
    expect(toggle.textContent).toContain('Rematch?');
    expect(toggle.textContent).toContain('2 unread messages');
  });

  it('opens the log and sends a trimmed message', () => {
    render(<ChatDock />);

    fireEvent.click(screen.getByRole('button', { name: /Chat/ }));
    expect(screen.getByText('Ready when you are')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Chat/ }).textContent).not.toContain('unread');

    const input = screen.getByRole('textbox', { name: 'Say something…' });
    fireEvent.change(input, { target: { value: '  gg  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Send' }));

    expect(comms.sendChat).toHaveBeenCalledWith('gg');
    fireEvent.click(screen.getByRole('button', { name: /Chat/ }));
  });
});
