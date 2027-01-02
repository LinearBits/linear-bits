/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, render, waitFor } from '@testing-library/react';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import { DEFAULT_LEARNING_PROFILE } from '@/surfaces/learning/learn/dashboard/learningInsights';
import { learnFirstRunTourActive } from '@/store/learn/firstVisitDialogs';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { InterviewSetupHost } from './InterviewSetupHost';
import {
  closeInterviewSetup,
  interviewSetupRequest,
  resetInterviewSetupForTests,
} from '@/store/learn/interviewSetupStore';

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
  let runtime = createTestRuntime();
  const wrap = (node: React.ReactElement) => (
    <RuntimeProvider runtime={runtime}>{node}</RuntimeProvider>
  );

  beforeEach(() => {
    localStorage.clear();
    runtime = createTestRuntime();
    resetInterviewSetupForTests(runtime);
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
    closeInterviewSetup(runtime);
    resetInterviewSetupForTests(runtime);
  });

  it('opens on My Learning when Pro is confirmed and the interview is empty', async () => {
    await act(async () => {
      render(wrap(<InterviewSetupHost />));
    });
    await waitFor(() => expect(interviewSetupRequest(runtime)?.source).toBe('auto'));
  });

  it('waits for the welcome tour before opening on My Learning', async () => {
    learnFirstRunTourActive.set(true);
    render(wrap(<InterviewSetupHost />));
    expect(interviewSetupRequest(runtime)).toBeNull();

    act(() => learnFirstRunTourActive.set(false));
    await waitFor(() => expect(interviewSetupRequest(runtime)?.source).toBe('auto'));
  });

  it('waits for the account profile to sync before asking on a new device', async () => {
    profileState.synced = false;
    const view = render(wrap(<InterviewSetupHost />));
    await act(async () => {});
    expect(interviewSetupRequest(runtime)).toBeNull();

    // The account's interview lands with the first sync: nothing to ask.
    profileState.profile = {
      ...DEFAULT_LEARNING_PROFILE,
      targetCompanyId: 'google',
      interviewDate: '2026-12-01',
    };
    profileState.synced = true;
    view.rerender(wrap(<InterviewSetupHost />));
    await act(async () => {});
    expect(interviewSetupRequest(runtime)).toBeNull();
  });

  it('asks once the first sync settles with no interview saved', async () => {
    profileState.synced = false;
    const view = render(wrap(<InterviewSetupHost />));
    await act(async () => {});
    expect(interviewSetupRequest(runtime)).toBeNull();

    profileState.synced = true;
    view.rerender(wrap(<InterviewSetupHost />));
    await waitFor(() => expect(interviewSetupRequest(runtime)?.source).toBe('auto'));
  });

  it('opens on the subscribed page before Open Learn', async () => {
    nav.route = 'subscribed';
    await act(async () => {
      render(wrap(<InterviewSetupHost />));
    });
    await waitFor(() => expect(interviewSetupRequest(runtime)?.source).toBe('subscribed'));
  });

  it('does not auto-open after a skip', async () => {
    localStorage.setItem(STORAGE_KEYS.INTERVIEW_SETUP_SKIPPED('user-1'), '1');
    await act(async () => {
      render(wrap(<InterviewSetupHost />));
    });
    expect(interviewSetupRequest(runtime)).toBeNull();
  });

  it('does not auto-open when a company or date is already set', async () => {
    profileState.profile = { ...DEFAULT_LEARNING_PROFILE, targetCompanyId: 'google' };
    await act(async () => {
      render(wrap(<InterviewSetupHost />));
    });
    expect(interviewSetupRequest(runtime)).toBeNull();
  });
});
