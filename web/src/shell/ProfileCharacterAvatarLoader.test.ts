import { describe, expect, it, vi } from 'vitest';

vi.mock('@/platform/session/authContext', () => ({
  useAuth: () => ({ updateMyProfile: vi.fn(), impersonating: false }),
}));

import { ProfileCharacterAvatar } from './ProfileCharacterAvatar';
import {
  loadProfileCharacterAvatar,
  resolveProfileCharacterAvatar,
} from './ProfileCharacterAvatarLoader';

const Fallback = () => null;

describe('loadProfileCharacterAvatar', () => {
  it('resolves the real avatar component for React.lazy', async () => {
    const loaded = await loadProfileCharacterAvatar(Fallback);
    expect(typeof loaded.default).toBe('function');
    expect(loaded.default).toBe(ProfileCharacterAvatar);
  });

  it('falls back instead of throwing when the namespace never arrived', () => {
    // A retired deploy's chunk is served as the missing-module stub; the
    // bundler's namespace read on it comes back undefined.
    expect(resolveProfileCharacterAvatar(undefined, Fallback).default).toBe(Fallback);
  });

  it('falls back when the module has no avatar export', () => {
    const stub = { default: {}, init: () => new Promise(() => undefined) };
    expect(
      resolveProfileCharacterAvatar(
        stub as unknown as Parameters<typeof resolveProfileCharacterAvatar>[0],
        Fallback,
      ).default,
    ).toBe(Fallback);
  });
});
