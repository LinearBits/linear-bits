/** @vitest-environment happy-dom */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import { RoomsStudioRoute } from './RoomsStudioRoute';

const auth = vi.hoisted(() => ({
  loading: false,
  authUnavailable: false,
  isAnonymous: true,
  profile: null as { id: string } | null,
}));

vi.mock('@/platform/session/authContext', () => ({ useAuthOptional: () => auth }));
vi.mock('@/surfaces/learning/rooms-studio/RoomScene', () => ({
  RoomScene: () => null,
}));

afterEach(cleanup);

describe('3D Rooms Studio access', () => {
  it('opens the rooms for a guest without a sign-in gate', async () => {
    render(<RoomsStudioRoute />);
    expect(await screen.findByRole('heading', { name: '3D Rooms Studio' })).toBeTruthy();
    expect(screen.getByRole('button', { name: /Algorithms House/ })).toBeTruthy();
    expect(screen.queryByRole('button', { name: 'Sign in to continue' })).toBeNull();
  });

  it('opens the rooms while account verification is unavailable', async () => {
    auth.authUnavailable = true;
    auth.loading = true;
    render(<RoomsStudioRoute />);
    expect(await screen.findByRole('heading', { name: '3D Rooms Studio' })).toBeTruthy();
    expect(screen.queryByRole('heading', { name: /temporarily unavailable/i })).toBeNull();
    auth.authUnavailable = false;
    auth.loading = false;
  });
});
