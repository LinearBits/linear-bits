/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, waitFor } from '@testing-library/react';
import { DEFAULT_LEARNING_PROFILE } from '@/surfaces/learning/learn/dashboard/learningInsights';
import { learnFirstRunTourActive } from '@/store/learn/firstVisitDialogs';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { InterviewSetupHost } from './InterviewSetupHost';
import {
  closeInterviewSetup,
  interviewSetupRequest,
  resetInterviewSetupForTests,
} from './interviewSetupStore';

const access = vi.hoisted(() => ({
  canMark: true,
  pending: false,
  planUnresolved: false,
}));
const auth = vi.hoisted(() => ({
  profile: { id: 'user-1' } as { id: string } | null,
  isAnonymous: false,
  userId: 'user-1',
}));
const nav = vi.hoisted(() => ({ route: 'learn' as string }));
const profileState = vi.hoisted(() => ({ profile: {} as unknown, synced: true }));

vi.mock('@/hooks/usePersonalizationAccess', () => ({
  usePersonalizationAccess: () => access,
}));

vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () => auth,
}));

vi.mock('@/store/workspace', () => ({
  useWorkspaceNavigation: () => nav,
}));

vi.mock('@/store/persistence/learnProfile', () => ({
  useDeviceLearnProfile: () => ({ profile: profileState.profile, weeklyGoal: 5 }),
  useLearnProfileFirstSyncSettled: () => profileState.synced,
}));

vi.mock('./InterviewSetupDialog', () => ({
  InterviewSetupDialog: () => <div data-testid="interview-setup-dialog" />,
}));

describe('InterviewSetupHost', () => {
  beforeEach(() => {
    localStorage.clear();
    resetInterviewSetupForTests();
    access.canMark = true;
    access.pending = false;
    access.planUnresolved = false;
    auth.profile = { id: 'user-1' };
    auth.isAnonymous = false;
    auth.userId = 'user-1';
    nav.route = 'learn';
    profileState.profile = { ...DEFAULT_LEARNING_PROFILE };
    profileState.synced = true;
  });

  afterEach(() => {
    learnFirstRunTourActive.set(false);
    closeInterviewSetup();
    resetInterviewSetupForTests();
  });

  it('opens on My Learning when Pro is confirmed and the interview is empty', async () => {
    await act(async () => {
      render(<InterviewSetupHost />);
    });
    await waitFor(() => expect(interviewSetupRequest()?.source).toBe('auto'));
  });

  it('waits for the welcome tour before opening on My Learning', async () => {
    learnFirstRunTourActive.set(true);
    render(<InterviewSetupHost />);
    expect(interviewSetupRequest()).toBeNull();

    act(() => learnFirstRunTourActive.set(false));
    await waitFor(() => expect(interviewSetupRequest()?.source).toBe('auto'));
  });

  it('waits for the account profile to sync before asking on a new device', async () => {
    profileState.synced = false;
    const view = render(<InterviewSetupHost />);
    await act(async () => {});
    expect(interviewSetupRequest()).toBeNull();

    // The account's interview lands with the first sync: nothing to ask.
    profileState.profile = {
      ...DEFAULT_LEARNING_PROFILE,
      targetCompanyId: 'google',
      interviewDate: '2026-12-01',
    };
    profileState.synced = true;
    view.rerender(<InterviewSetupHost />);
    await act(async () => {});
    expect(interviewSetupRequest()).toBeNull();
  });

  it('asks once the first sync settles with no interview saved', async () => {
    profileState.synced = false;
    const view = render(<InterviewSetupHost />);
    await act(async () => {});
    expect(interviewSetupRequest()).toBeNull();

    profileState.synced = true;
    view.rerender(<InterviewSetupHost />);
    await waitFor(() => expect(interviewSetupRequest()?.source).toBe('auto'));
  });

  it('opens on the subscribed page before Open Learn', async () => {
    nav.route = 'subscribed';
    await act(async () => {
      render(<InterviewSetupHost />);
    });
    await waitFor(() => expect(interviewSetupRequest()?.source).toBe('subscribed'));
  });

  it('does not auto-open after a skip', async () => {
    localStorage.setItem(STORAGE_KEYS.INTERVIEW_SETUP_SKIPPED('user-1'), '1');
    await act(async () => {
      render(<InterviewSetupHost />);
    });
    expect(interviewSetupRequest()).toBeNull();
  });

  it('does not auto-open when a company or date is already set', async () => {
    profileState.profile = { ...DEFAULT_LEARNING_PROFILE, targetCompanyId: 'google' };
    await act(async () => {
      render(<InterviewSetupHost />);
    });
    expect(interviewSetupRequest()).toBeNull();
  });
});
