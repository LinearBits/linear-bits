// @vitest-environment happy-dom
import { afterEach, beforeEach, expect, it } from 'vitest';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import {
  publishAccountSession,
  registerAccountSessionReset,
  resetAccountSessionForTests,
} from '@/lib/session/accountSession';
import { getDojoDialogState, openDojo } from '@/store/dojo/dojoDialogStore';
import { MOCK_ASSESSMENT_STORAGE_KEY } from '@/store/interview/mockAssessmentPersistence';
import {
  activateAudience,
  commitState,
  getRawMockState,
} from '@/store/interview/mockAssessmentState';
import {
  loadTemporaryCodeDraft,
  saveTemporaryCodeDraft,
} from '@/store/persistence/temporaryCodeDrafts';
import { claimPageTourRequest } from '@/surfaces/learning/learn/tour/tourStore';

let runtime: AppRuntime;
let disconnect: () => void;

beforeEach(() => {
  resetAccountSessionForTests();
  runtime = createTestRuntime();
  disconnect = registerAccountSessionReset(() => runtime.resetAccountState());
});
afterEach(() => {
  disconnect();
  localStorage.removeItem(MOCK_ASSESSMENT_STORAGE_KEY);
});

const guest = () => publishAccountSession({ id: 'g1', anonymous: true });
const signIn = (id = 'u1') => publishAccountSession({ id, anonymous: false });
const signOut = () => publishAccountSession({ id: null, anonymous: false });

it('keeps code typed before signing in, and drops it when the account leaves', () => {
  saveTemporaryCodeDraft('two-sum', 'typed', runtime);
  guest();
  signIn();
  expect(loadTemporaryCodeDraft('two-sum', runtime)).toBe('typed');
  signOut();
  expect(loadTemporaryCodeDraft('two-sum', runtime)).toBe('');

  signIn();
  saveTemporaryCodeDraft('two-sum', 'first account', runtime);
  signIn('u2');
  expect(loadTemporaryCodeDraft('two-sum', runtime)).toBe('');
});

it('leaves a game opened from a link on screen when the session settles', () => {
  openDojo({ gameId: 'snake' }, runtime);
  signIn();
  expect(getDojoDialogState(runtime).open).toBe(true);
});

it('finds a running assessment again when the session settles after a reload', () => {
  signIn();
  const audience = { userId: 'u1', isAnonymous: false } as never;
  activateAudience(audience, runtime);
  commitState(
    {
      ownerUserId: 'u1',
      revision: '1',
      sessionKey: 's1',
      value: { session: { startedAt: 1 }, problems: [] } as never,
      clearedSessionKey: null,
    },
    runtime,
  );
  signOut();
  signIn();
  activateAudience(audience, runtime);
  expect(getRawMockState(runtime).sessionKey).toBe('s1');
});

it('does not replay a tour already shown when the visitor signs in', () => {
  expect(claimPageTourRequest(1, runtime)).toBe(true);
  signIn();
  expect(claimPageTourRequest(1, runtime)).toBe(false);
});
