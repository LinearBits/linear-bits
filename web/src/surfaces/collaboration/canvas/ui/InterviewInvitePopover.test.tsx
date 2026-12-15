// @vitest-environment happy-dom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const permissions = vi.hoisted(() => ({ host: true }));
vi.mock('@/surfaces/collaboration/collab', () => ({
  useCanvasCollab: () => ({
    room: 'ROOM1234',
    session: { kind: 'interview', guestToken: 'tok' },
    isCollaborating: true,
    isHost: permissions.host,
  }),
}));
vi.mock('@/surfaces/collaboration/collab/useInterviewInviteUrl', () => ({
  useInterviewInviteUrl: () => 'https://linearbits.com/join?room=ROOM1234',
}));

import { InterviewInvitePopover } from './InterviewInvitePopover';

afterEach(() => {
  cleanup();
  permissions.host = true;
});

const panel = () => screen.queryByRole('dialog', { name: 'Invite candidate' });

describe('InterviewInvitePopover focus', () => {
  it('keeps candidate controls hidden for a non-host even on auto-open', () => {
    permissions.host = false;
    render(<InterviewInvitePopover btnClass="" autoOpen />);
    expect(panel()).toBeNull();
    expect(screen.queryByRole('button', { name: 'Interview invite' })).toBeNull();
  });

  it('links the disclosure and QR region and offers an explicit close button', async () => {
    render(<InterviewInvitePopover btnClass="" />);
    const trigger = screen.getByRole('button', { name: 'Interview invite' });
    fireEvent.click(trigger);
    await waitFor(() => expect(panel()?.className).not.toContain('invisible'));
    expect(trigger.getAttribute('aria-controls')).toBe(panel()?.id);
    const qr = screen.getByRole('button', { name: 'Show QR code' });
    fireEvent.click(qr);
    expect(document.getElementById(qr.getAttribute('aria-controls') ?? '')?.textContent).toContain(
      'Scan to join',
    );
    fireEvent.click(screen.getByRole('button', { name: 'Close invite' }));
    expect(panel()).toBeNull();
  });

  it('opens on session start without taking focus from the host', async () => {
    const view = render(<button type="button">Host work</button>);
    const work = screen.getByRole('button', { name: 'Host work' });
    act(() => work.focus());
    view.rerender(
      <>
        <button type="button">Host work</button>
        <InterviewInvitePopover btnClass="" autoOpen />
      </>,
    );
    await waitFor(() => expect(panel()?.className).not.toContain('invisible'));
    expect(document.activeElement).toBe(work);
  });

  it('moves focus in when the host opens it, and back to the trigger on Escape', async () => {
    render(<InterviewInvitePopover btnClass="" />);
    const trigger = screen.getByRole('button', { name: 'Interview invite' });
    act(() => trigger.focus());
    fireEvent.click(trigger);
    await waitFor(() =>
      expect(document.activeElement).toBe(screen.getByLabelText('Interview invite link')),
    );

    fireEvent.keyDown(document.activeElement!, { key: 'Escape' });
    await waitFor(() => expect(panel()).toBeNull());
    expect(document.activeElement).toBe(trigger);
  });
});
