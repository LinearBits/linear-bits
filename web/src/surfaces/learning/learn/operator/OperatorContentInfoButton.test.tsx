/** @vitest-environment happy-dom */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { OperatorContentInfoButton } from './OperatorContentInfoButton';

const identity = vi.hoisted(() => ({
  profile: null as null | {
    email: string;
    admin_role: string;
    admin_email_domain?: string;
    admin_modules?: Record<string, string>;
  },
  impersonating: false,
  isAnonymous: false as boolean,
}));

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => ({
    userId: identity.profile ? 'operator' : null,
    profile: identity.profile,
    loading: false,
    impersonating: identity.impersonating,
    isAnonymous: identity.isAnonymous,
  }),
}));

afterEach(() => {
  cleanup();
  identity.profile = null;
  identity.impersonating = false;
  identity.isAnonymous = false;
});

const rows = [{ label: 'Room ID', value: 'room-1' }];

describe('OperatorContentInfoButton', () => {
  it('is visible only to an operator with Content Studio access in their own session', () => {
    const view = render(<OperatorContentInfoButton title="Room" recordKey="room-1" rows={rows} />);
    expect(screen.queryByRole('button', { name: 'Information about Room' })).toBeNull();

    identity.profile = { email: 'writer@linearbits.com', admin_role: 'admin' };
    view.rerender(<OperatorContentInfoButton title="Room" recordKey="room-1" rows={rows} />);
    expect(screen.queryByRole('button', { name: 'Information about Room' })).toBeNull();

    identity.profile = {
      email: 'writer@linearbits.com',
      admin_role: 'admin',
      admin_modules: { content: 'view' },
    };
    view.rerender(<OperatorContentInfoButton title="Room" recordKey="room-1" rows={rows} />);
    expect(screen.getByRole('button', { name: 'Information about Room' })).toBeTruthy();

    identity.profile = { email: 'editor@linearbits.com', admin_role: 'editor' };
    view.rerender(<OperatorContentInfoButton title="Room" recordKey="room-1" rows={rows} />);
    expect(screen.queryByRole('button', { name: 'Information about Room' })).toBeNull();

    identity.profile = {
      email: 'writer@linearbits.com',
      admin_role: 'admin',
      admin_modules: { content: 'view' },
    };
    identity.isAnonymous = true;
    view.rerender(<OperatorContentInfoButton title="Room" recordKey="room-1" rows={rows} />);
    expect(screen.queryByRole('button', { name: 'Information about Room' })).toBeNull();
    identity.isAnonymous = false;

    identity.impersonating = true;
    view.rerender(<OperatorContentInfoButton title="Room" recordKey="room-1" rows={rows} />);
    expect(screen.queryByRole('button', { name: 'Information about Room' })).toBeNull();

    identity.impersonating = false;
    identity.profile = {
      email: 'writer@example.com',
      admin_role: 'admin',
      admin_modules: { content: 'view' },
    };
    view.rerender(<OperatorContentInfoButton title="Room" recordKey="room-1" rows={rows} />);
    expect(screen.queryByRole('button', { name: 'Information about Room' })).toBeNull();

    identity.profile = { email: 'admin@linearbits.com', admin_role: 'owner' };
    view.rerender(<OperatorContentInfoButton title="Room" recordKey="room-1" rows={rows} />);
    expect(screen.getByRole('button', { name: 'Information about Room' })).toBeTruthy();

    identity.profile = {
      email: 'owner@fork.example',
      admin_role: 'owner',
      admin_email_domain: 'fork.example',
    };
    view.rerender(<OperatorContentInfoButton title="Room" recordKey="room-1" rows={rows} />);
    expect(screen.getByRole('button', { name: 'Information about Room' })).toBeTruthy();

    identity.profile = {
      email: 'admin@linearbits.com',
      admin_role: 'owner',
      admin_email_domain: 'fork.example',
    };
    view.rerender(<OperatorContentInfoButton title="Room" recordKey="room-1" rows={rows} />);
    expect(screen.queryByRole('button', { name: 'Information about Room' })).toBeNull();
  });

  it('loads recorded dates only after the operator opens it', async () => {
    identity.profile = { email: 'admin@linearbits.com', admin_role: 'owner' };
    const load = vi.fn().mockResolvedValue({
      rows: [{ label: 'Record created', value: 'Oct 29, 2026', dateTime: '2026-10-29T12:00:00Z' }],
    });
    render(<OperatorContentInfoButton title="Room" recordKey="room-1" rows={rows} load={load} />);
    expect(load).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Information about Room' }));
    await waitFor(() => expect(screen.getByText('Oct 29, 2026')).toBeTruthy());
    expect(load).toHaveBeenCalledTimes(1);
    expect(screen.getByText('room-1')).toBeTruthy();
  });
});
