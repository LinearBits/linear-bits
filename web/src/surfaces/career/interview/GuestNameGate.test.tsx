/**
 * @vitest-environment happy-dom
 */
import { fireEvent, render, screen } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { GuestNameGate } from './GuestNameGate';
import { getGuestInviteToken, latchGuestInviteToken } from '@/store/session/guestInviteToken';
import type { InterviewGuestGate } from './useInterviewGuestGate';

const mocks = vi.hoisted(() => ({
  gate: {} as InterviewGuestGate,
}));

vi.mock('./useInterviewGuestGate', () => ({
  useInterviewGuestGate: () => mocks.gate,
}));

const gateOf = (
  phase: InterviewGuestGate['phase'],
  extra: Partial<InterviewGuestGate> = {},
): InterviewGuestGate => ({
  phase,
  title: 'Frontend loop',
  purpose: 'interview',
  submit: vi.fn(),
  submitting: false,
  submitError: null,
  retry: vi.fn(),
  admitted: false,
  connectionSlow: false,
  waitingCheckFailed: false,
  retryConnection: vi.fn(),
  restoringHost: false,
  ...extra,
});

beforeEach(() => {
  mocks.gate = gateOf('name');
  sessionStorage.clear();
});

describe('GuestNameGate', () => {
  it('renders nothing while inactive', () => {
    mocks.gate = gateOf('inactive');
    const { container } = render(<GuestNameGate />);
    expect(container.innerHTML).toBe('');
    expect(document.querySelector('.guest-name-gate')).toBeNull();
  });

  it('portals a labelled modal dialog to the body, outside the canvas pane', () => {
    const { container } = render(<GuestNameGate />);
    const dialog = screen.getByRole('dialog');
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(dialog.getAttribute('aria-label')).toBe('Join “Frontend loop”');
    expect(dialog.className).toContain('fixed');
    expect(container.contains(dialog)).toBe(false);
    expect(document.body.contains(dialog)).toBe(true);
  });

  it('keeps Tab inside the gate instead of reaching the studio behind it', () => {
    render(
      <>
        <button tabIndex={0} type="button">
          Console settings
        </button>
        <GuestNameGate />
      </>,
    );
    const outside = screen.getByRole('button', { name: 'Console settings' });
    outside.focus();
    expect(document.activeElement).toBe(outside);

    fireEvent.keyDown(document, { key: 'Tab' });
    expect(screen.getByRole('dialog').contains(document.activeElement)).toBe(true);
  });

  it('blocks a second Join while admission is in flight', () => {
    mocks.gate = gateOf('name', { submitting: true });
    render(<GuestNameGate />);
    const join = screen.getByRole('button', { name: /Joining/ });
    expect(join.hasAttribute('disabled')).toBe(true);
    const input = screen.getByLabelText('Your name');
    fireEvent.change(input, { target: { value: 'Ada' } });
    fireEvent.keyDown(input, { key: 'Enter' });
    expect(mocks.gate.submit).not.toHaveBeenCalled();
  });

  it('announces an admission failure instead of joining the room', () => {
    mocks.gate = gateOf('name', { submitError: "Couldn't join the room. Try again." });
    render(<GuestNameGate />);
    expect(screen.getByRole('alert').textContent).toBe("Couldn't join the room. Try again.");
  });

  it('shows that the host admitted the candidate and offers a connection retry', () => {
    mocks.gate = gateOf('waiting', { admitted: true, connectionSlow: true });
    render(<GuestNameGate />);
    expect(screen.getByRole('dialog').getAttribute('aria-label')).toBe(
      'Still connecting to the room',
    );
    expect(screen.getByText(/The host admitted you/)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Reconnect' }));
    expect(mocks.gate.retryConnection).toHaveBeenCalledTimes(1);
  });

  it('forgets a waiting invite when the candidate leaves for home', () => {
    latchGuestInviteToken('invite-abc');
    mocks.gate = gateOf('waiting');
    render(<GuestNameGate />);
    const home = screen.getByRole('link', { name: 'Back to home' });
    fireEvent.click(home, { ctrlKey: true });
    expect(getGuestInviteToken()).toBe('invite-abc');
    fireEvent.click(home);
    expect(getGuestInviteToken()).toBeNull();
  });

  it('lets a guest leave the name card by link or Escape, forgetting the invite', () => {
    latchGuestInviteToken('invite-abc');
    const assign = vi.fn();
    vi.stubGlobal('location', { ...window.location, assign });
    render(<GuestNameGate />);
    expect(screen.getByRole('link', { name: 'Back to home' })).toBeTruthy();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(assign).toHaveBeenCalledWith('/');
    expect(getGuestInviteToken()).toBeNull();
    vi.unstubAllGlobals();
  });

  it('offers the name this tab joined with after a reload, without joining', async () => {
    const { rememberGuestName } = await import('@/store/session/guestSessionStore');
    rememberGuestName('  Ada Lovelace ');
    render(<GuestNameGate />);
    expect((screen.getByLabelText('Your name') as HTMLInputElement).value).toBe('Ada Lovelace');
    expect(mocks.gate.submit).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /Join interview/ }));
    expect(mocks.gate.submit).toHaveBeenCalledWith('Ada Lovelace');
  });

  it('keeps one root across phases so the trap stays attached', () => {
    const { rerender } = render(<GuestNameGate />);
    const first = screen.getByRole('dialog');
    mocks.gate = gateOf('closed');
    rerender(<GuestNameGate />);
    const next = screen.getByRole('dialog');
    expect(next).toBe(first);
    expect(next.getAttribute('aria-label')).toBe('Interview closed');
  });

  it('names no session kind on a link closed before the server described it', () => {
    mocks.gate = gateOf('closed', { purpose: null });
    render(<GuestNameGate />);
    expect(screen.getByRole('dialog').getAttribute('aria-label')).toBe('Session closed');
    expect(screen.queryByText(/interview/i)).toBeNull();
  });

  it('does not tell a returning host to ask the host for an invite', () => {
    mocks.gate = gateOf('closed', { restoringHost: true });
    render(<GuestNameGate />);
    expect(screen.getByText(/has ended\. Start a new one from the board/)).toBeTruthy();
    expect(screen.queryByText(/Ask the host/)).toBeNull();
  });
});
