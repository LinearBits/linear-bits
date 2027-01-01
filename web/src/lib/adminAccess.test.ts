import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Profile } from '@linearbits/shared';
import {
  canOpenAdminConsole,
  canOpenChannelTranscripts,
  canOpenJobs,
  canOpenYouTubeStudio,
  configuredAdminIdentifier,
} from './adminAccess';

function profile(patch: Partial<Profile>): Profile {
  return { id: 'p1', display_name: 'Ada', ...patch } as Profile;
}

afterEach(() => vi.unstubAllEnvs());

describe('admin console access', () => {
  it('uses VITE_ADMIN_EMAIL only to prefill sign-in', () => {
    vi.stubEnv('VITE_ADMIN_EMAIL', '  admin@linearbits.com \n');
    expect(configuredAdminIdentifier()).toBe('admin@linearbits.com');
    expect(
      canOpenAdminConsole(profile({ email: 'teammate@linearbits.com', admin_role: 'admin' })),
    ).toBe(true);
    expect(canOpenAdminConsole(profile({ email: 'admin@linearbits.com' }))).toBe(false);
  });

  it('uses the backend-granted role even when an old identity lock is configured', () => {
    vi.stubEnv('VITE_ADMIN_EMAIL', 'admin@linearbits.com');
    vi.stubEnv('VITE_ADMIN_LOCK_IDENTITY', 'true');
    expect(
      canOpenAdminConsole(profile({ email: 'teammate@linearbits.com', admin_role: 'admin' })),
    ).toBe(true);
    expect(canOpenAdminConsole(profile({ email: 'learner@linearbits.com' }))).toBe(false);
  });
});

describe('YouTube Studio access', () => {
  it('opens for the platform admin and every admin, with or without grants', () => {
    expect(
      canOpenYouTubeStudio(profile({ email: 'admin@linearbits.com', admin_role: 'owner' })),
    ).toBe(true);
    expect(canOpenYouTubeStudio(profile({ admin_role: 'admin' }))).toBe(true);
    expect(
      canOpenYouTubeStudio(profile({ admin_role: 'admin', admin_modules: { content: 'manage' } })),
    ).toBe(true);
    expect(canOpenYouTubeStudio(profile({ is_admin: true }))).toBe(true);
  });

  it('stays closed to learners and legacy roles', () => {
    expect(canOpenYouTubeStudio(null)).toBe(false);
    expect(canOpenYouTubeStudio(profile({}))).toBe(false);
    expect(canOpenYouTubeStudio(profile({ admin_role: 'editor' }))).toBe(false);
    expect(
      canOpenYouTubeStudio(
        profile({ admin_role: 'support', admin_modules: { youtube: 'manage' } }),
      ),
    ).toBe(false);
  });

  it('opens Jobs to all platform staff roles until the customer flag opens it to everyone', () => {
    expect(canOpenJobs(profile({ admin_role: 'owner' }), false)).toBe(true);
    expect(canOpenJobs(profile({ admin_role: 'admin' }), false)).toBe(true);
    expect(canOpenJobs(profile({ admin_role: 'editor' }), false)).toBe(true);
    expect(canOpenJobs(profile({ admin_role: 'support' }), false)).toBe(true);
    expect(canOpenJobs(profile({}), false)).toBe(false);
    expect(canOpenJobs(null, false)).toBe(false);
    expect(canOpenJobs(profile({}), true)).toBe(true);
    expect(canOpenJobs(null, true)).toBe(true);
  });

  it('gives the channel transcripts to both admin roles only', () => {
    expect(canOpenChannelTranscripts(profile({ admin_role: 'owner' }))).toBe(true);
    expect(canOpenChannelTranscripts(profile({ admin_role: 'admin' }))).toBe(true);
    expect(canOpenChannelTranscripts(profile({ is_admin: true }))).toBe(true);
    expect(canOpenChannelTranscripts(profile({ admin_role: 'editor' }))).toBe(false);
    expect(canOpenChannelTranscripts(profile({ admin_role: 'support' }))).toBe(false);
    expect(canOpenChannelTranscripts(profile({}))).toBe(false);
  });
});
