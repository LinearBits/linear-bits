/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import type { TechPrepSkillState, TechPrepStatePayload } from '@/platform/api/techPrepApi';

const api = vi.hoisted(() => ({
  fetchTechPrepState: vi.fn(),
  saveTechPrepProfile: vi.fn(),
  saveTechPrepSkillState: vi.fn(),
  recordTechPrepAttempt: vi.fn(),
  toggleTechPrepQuestion: vi.fn(),
}));
const auth = vi.hoisted(() => ({ value: null as Record<string, unknown> | null }));
const billing = vi.hoisted(() => ({
  value: null as {
    me: object | null;
    meError: boolean;
    loading: boolean;
    can: (feature: string) => boolean;
    refresh: () => Promise<boolean>;
  } | null,
}));

vi.mock('@/platform/api/techPrepApi', () => api);
vi.mock('@/platform/session/authContext', () => ({ useAuthOptional: () => auth.value }));
vi.mock('@linearbits/shared/billing/EntitlementsProvider', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@linearbits/shared/billing/EntitlementsProvider')>()),
  useOptionalEntitlements: () => billing.value,
}));
vi.mock('@/hooks/useEntitlements', () => ({
  useEntitlements: () => ({
    can: (feature: string) => billing.value?.can(feature) ?? false,
    loading: false,
    minPlan: () => 'pro',
    catalog: [],
  }),
}));

import { publishAccountSession } from '@/lib/session/accountSession';
import {
  resetLearningStoragePrefsForTests,
  setLearningStorageMode,
} from '@/store/user-prefs/learningStoragePrefs';
import { readTechPrepCopy, techPrepCopyKey } from '@/hooks/techPrep/techPrepDeviceCopy';
import { useTechPrepController } from './useTechPrepController';

function skill(skillId: string, patch: Partial<TechPrepSkillState> = {}): TechPrepSkillState {
  return {
    skillId,
    mastery: 'not_started',
    starred: false,
    flashcardsReviewed: 0,
    incidentsSolved: 0,
    practicedQuestionIds: [],
    notes: '',
    updatedAt: '2026-01-01T00:00:00Z',
    ...patch,
  };
}

function state(patch: Partial<TechPrepStatePayload> = {}): TechPrepStatePayload {
  return {
    profile: { categoryOrder: [], studyPackItems: [] },
    skills: [],
    recentAttempts: [],
    statsBySkill: {},
    ...patch,
  };
}

const ok = <T,>(data: T) => ({ ok: true as const, status: 200, data });
const failed = { ok: false as const, status: 503, error: 'unavailable' };

function seed(viewer: string, skills: TechPrepSkillState[], profile: object = {}) {
  localStorage.setItem(
    techPrepCopyKey(viewer),
    JSON.stringify({
      profile: { categoryOrder: [], studyPackItems: [], ...profile },
      skills: Object.fromEntries(skills.map((row) => [row.skillId, row])),
      statsBySkill: {},
    }),
  );
}

function signIn(id: string, plan: 'pro' | 'free' | 'unread') {
  auth.value = {
    loading: false,
    configured: true,
    isAnonymous: false,
    userId: id,
    profile: { id },
    identityEpoch: 1,
  };
  billing.value = {
    me: plan === 'unread' ? null : {},
    meError: plan === 'unread',
    loading: false,
    can: () => plan === 'pro',
    refresh: vi.fn(async () => true),
  };
  publishAccountSession({ id, anonymous: false });
}

beforeEach(() => {
  localStorage.clear();
  resetLearningStoragePrefsForTests();
  for (const mock of Object.values(api)) mock.mockReset();
  api.saveTechPrepSkillState.mockImplementation(async (skillId: string, body: object) =>
    ok({ skill: skill(skillId, { ...body, updatedAt: '2026-06-01T00:00:00Z' }) }),
  );
  api.saveTechPrepProfile.mockImplementation(async (body: object) => ok({ profile: body }));
  publishAccountSession({ id: null, anonymous: true });
  auth.value = null;
  billing.value = null;
});
afterEach(cleanup);

describe('useTechPrepController account saving', () => {
  it('adds guest and device work to the saved state without replacing it', async () => {
    seed('guest', [skill('redis', { starred: true, notes: 'guest note' })]);
    seed('account:a', [
      skill('kafka', { mastery: 'studying', notes: 'device note' }),
      skill('docker'),
    ]);
    seed('account:b', [skill('rust', { notes: 'someone else' })]);
    signIn('a', 'pro');
    api.fetchTechPrepState.mockResolvedValue(
      ok(
        state({
          skills: [
            skill('kafka', { mastery: 'mastered', notes: 'saved note' }),
            skill('docker', { notes: 'keep me' }),
          ],
        }),
      ),
    );

    const { result } = renderHook(() => useTechPrepController());
    await waitFor(() => expect(result.current.saveStatus).toBe('saved'));

    const sent = Object.fromEntries(api.saveTechPrepSkillState.mock.calls);
    expect(Object.keys(sent).sort()).toEqual(['kafka', 'redis']);
    expect(sent.redis).toMatchObject({ starred: true, notes: 'guest note' });
    expect(sent.kafka.mastery).toBe('mastered');
    expect(sent.kafka.notes).toContain('saved note');
    expect(sent.kafka.notes).toContain('device note');
    expect(api.saveTechPrepProfile).not.toHaveBeenCalled();
    expect(localStorage.getItem(techPrepCopyKey('guest'))).toBeNull();
    expect(localStorage.getItem(techPrepCopyKey('account:a'))).toBeNull();
    expect(readTechPrepCopy('account:b').skills.rust?.notes).toBe('someone else');
  });

  it('keeps the parts whose save failed and sends them on retry', async () => {
    seed('account:c', [skill('redis', { notes: 'one' }), skill('kafka', { notes: 'two' })]);
    signIn('c', 'pro');
    api.fetchTechPrepState.mockResolvedValue(ok(state()));
    api.saveTechPrepSkillState.mockImplementation(async (skillId: string, body: object) =>
      skillId === 'kafka' ? failed : ok({ skill: skill(skillId, body) }),
    );

    const { result } = renderHook(() => useTechPrepController());
    await waitFor(() => expect(result.current.saveStatus).toBe('unsent'));
    expect(Object.keys(readTechPrepCopy('account:c').skills)).toEqual(['kafka']);

    api.saveTechPrepSkillState.mockImplementation(async (skillId: string, body: object) =>
      ok({ skill: skill(skillId, body) }),
    );
    await act(() => result.current.retrySave());
    await waitFor(() => expect(result.current.saveStatus).toBe('saved'));
    expect(localStorage.getItem(techPrepCopyKey('account:c'))).toBeNull();
  });

  it('never writes over saved work that has not loaded, and merges the edit after a retry', async () => {
    signIn('d', 'pro');
    api.fetchTechPrepState.mockRejectedValue(new Error('offline'));
    const { result } = renderHook(() => useTechPrepController());
    await waitFor(() => expect(result.current.saveStatus).toBe('error'), { timeout: 8000 });

    act(() => {
      result.current.toggleSkillStar('kafka');
      result.current.setCategoryOrder(['backend']);
    });
    expect(api.saveTechPrepSkillState).not.toHaveBeenCalled();
    expect(api.saveTechPrepProfile).not.toHaveBeenCalled();
    expect(result.current.skillStateById.get('kafka')?.starred).toBe(true);

    api.fetchTechPrepState.mockResolvedValue(
      ok(state({ skills: [skill('kafka', { mastery: 'mastered', notes: 'saved note' })] })),
    );
    await act(() => result.current.retrySave());
    await waitFor(() => expect(result.current.saveStatus).toBe('saved'));
    expect(api.saveTechPrepSkillState).toHaveBeenCalledTimes(1);
    expect(api.saveTechPrepSkillState.mock.calls[0]![1]).toMatchObject({
      starred: true,
      mastery: 'mastered',
      notes: 'saved note',
    });
    expect(api.saveTechPrepProfile.mock.calls[0]![0]).toMatchObject({ categoryOrder: ['backend'] });
  }, 15_000);

  it('keeps everything on the device when the learner chose device only', async () => {
    signIn('e', 'pro');
    setLearningStorageMode('e', 'device');
    const { result } = renderHook(() => useTechPrepController());
    act(() => result.current.toggleSkillStar('kafka'));

    expect(result.current.saveStatus).toBe('device');
    expect(result.current.deviceOnly).toBe(true);
    expect(result.current.canSyncCloud).toBe(false);
    expect(readTechPrepCopy('account:e').skills.kafka?.starred).toBe(true);
    expect(api.fetchTechPrepState).not.toHaveBeenCalled();
    expect(api.saveTechPrepSkillState).not.toHaveBeenCalled();
  });

  it('shows no lock while the plan cannot be read, and one once it is known to be Free', () => {
    signIn('f', 'unread');
    const { result, rerender } = renderHook(() => useTechPrepController());
    expect(result.current.saveStatus).toBe('unconfirmed');
    expect(result.current.canProDrills).toBe(false);
    expect(result.current.proDrillsLocked).toBe(false);
    expect(result.current.printPackLocked).toBe(false);

    signIn('f', 'free');
    rerender();
    expect(result.current.proDrillsLocked).toBe(true);
    expect(result.current.printPackLocked).toBe(true);
  });

  it('keeps what the account returned after the plan ends', async () => {
    signIn('g', 'pro');
    api.fetchTechPrepState.mockResolvedValue(
      ok(state({ skills: [skill('kafka', { notes: 'saved note' })] })),
    );
    const { result, rerender } = renderHook(() => useTechPrepController());
    await waitFor(() => expect(result.current.saveStatus).toBe('saved'));

    signIn('g', 'free');
    rerender();
    await waitFor(() => expect(result.current.saveStatus).toBe('device'));
    expect(result.current.skillStateById.get('kafka')?.notes).toBe('saved note');
    expect(readTechPrepCopy('account:g').skills.kafka?.notes).toBe('saved note');
  });
});
