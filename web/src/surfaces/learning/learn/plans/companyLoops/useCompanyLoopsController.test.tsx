/**
 * @vitest-environment happy-dom
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { act, cleanup, renderHook, waitFor } from '@testing-library/react';
import type { CompanyLoopProgress, CompanyLoopsPayload } from '@/platform/api/companyLoopsApi';

const api = vi.hoisted(() => ({ fetchCompanyLoops: vi.fn(), saveCompanyLoopProgress: vi.fn() }));
const auth = vi.hoisted(() => ({ value: null as Record<string, unknown> | null }));
const billing = vi.hoisted(() => ({ value: null as Record<string, unknown> | null, pro: false }));

vi.mock('@/platform/api/companyLoopsApi', () => api);
vi.mock('@/platform/session/authContext', () => ({ useAuthOptional: () => auth.value }));
vi.mock('@linearbits/shared/billing/EntitlementsProvider', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@linearbits/shared/billing/EntitlementsProvider')>()),
  useOptionalEntitlements: () => billing.value,
}));
vi.mock('@/hooks/useEntitlements', () => ({
  useEntitlements: () => ({
    can: () => billing.pro,
    loading: false,
    minPlan: () => 'pro',
    catalog: [],
  }),
}));

import { publishAccountSession } from '@/lib/session/accountSession';
import { companyLoopCopyKey, readCompanyLoopCopy } from './companyLoopDeviceCopy';
import { useCompanyLoopsController } from './useCompanyLoopsController';

function row(patch: Partial<CompanyLoopProgress> = {}): CompanyLoopProgress {
  return {
    companyId: 'google',
    targetLevel: 'junior',
    completedRoundIds: [],
    notes: '',
    updatedAt: '2026-01-01T00:00:00Z',
    ...patch,
  };
}

function payload(progress: CompanyLoopProgress[]): CompanyLoopsPayload {
  const round = (id: string) => ({ id, companyId: 'google', level: 'junior', sortOrder: 1 });
  return {
    playbooks: [{ companyId: 'google', rounds: [round('r1'), round('r2'), round('r3')] }],
    progress: Object.fromEntries(progress.map((item) => [item.companyId, item])),
    hasProLoops: true,
  } as unknown as CompanyLoopsPayload;
}

const ok = <T,>(data: T) => ({ ok: true as const, status: 200, data });

function seed(viewer: string, item: CompanyLoopProgress) {
  localStorage.setItem(companyLoopCopyKey(viewer), JSON.stringify({ [item.companyId]: item }));
}

function signInPro(id: string) {
  auth.value = {
    loading: false,
    configured: true,
    isAnonymous: false,
    userId: id,
    profile: { id },
    identityEpoch: 1,
  };
  billing.pro = true;
  billing.value = { me: {}, meError: false, loading: false, can: () => true, refresh: vi.fn() };
  publishAccountSession({ id, anonymous: false });
}

beforeEach(() => {
  localStorage.clear();
  api.fetchCompanyLoops.mockReset();
  api.saveCompanyLoopProgress.mockReset();
  api.saveCompanyLoopProgress.mockImplementation(async (companyId: string, body: object) =>
    ok({ progress: row({ companyId, ...body }) }),
  );
  publishAccountSession({ id: null, anonymous: true });
});
afterEach(cleanup);

describe('useCompanyLoopsController account saving', () => {
  it('adds guest and device progress to the saved row and drops rounds that no longer exist', async () => {
    seed('guest', row({ completedRoundIds: ['r2', 'retired'], notes: 'guest note' }));
    seed('account:a', row({ completedRoundIds: ['r3'] }));
    signInPro('a');
    api.fetchCompanyLoops.mockResolvedValue(
      ok(payload([row({ targetLevel: 'mid', completedRoundIds: ['r1'], notes: 'saved note' })])),
    );

    const { result } = renderHook(() => useCompanyLoopsController());
    await waitFor(() => expect(api.saveCompanyLoopProgress).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(localStorage.getItem(companyLoopCopyKey('account:a'))).toBeNull());

    const [companyId, body] = api.saveCompanyLoopProgress.mock.calls[0]!;
    expect(companyId).toBe('google');
    expect([...body.completedRoundIds].sort()).toEqual(['r1', 'r2', 'r3']);
    expect(body.targetLevel).toBe('mid');
    expect(body.notes).toContain('saved note');
    expect(body.notes).toContain('guest note');
    expect(localStorage.getItem(companyLoopCopyKey('guest'))).toBeNull();
    expect(result.current.canSyncCloud).toBe(true);
  });

  it('holds edits on the device until saved progress loads, then merges them', async () => {
    signInPro('b');
    let answer: (value: unknown) => void = () => {};
    api.fetchCompanyLoops.mockReturnValue(new Promise((resolve) => (answer = resolve)));
    const { result } = renderHook(() => useCompanyLoopsController());

    act(() => result.current.saveNotes('google', 'typed early', 'junior'));
    expect(api.saveCompanyLoopProgress).not.toHaveBeenCalled();
    expect(result.current.saveStatus).toBe('loading');
    expect(readCompanyLoopCopy('account:b').google?.notes).toBe('typed early');

    await act(async () =>
      answer(ok(payload([row({ completedRoundIds: ['r1'], notes: 'saved note' })]))),
    );
    await waitFor(() => expect(api.saveCompanyLoopProgress).toHaveBeenCalledTimes(1));
    const body = api.saveCompanyLoopProgress.mock.calls[0]![1];
    expect(body.completedRoundIds).toEqual(['r1']);
    expect(body.notes).toContain('saved note');
    expect(body.notes).toContain('typed early');
  });

  it('keeps an edit whose save failed', async () => {
    signInPro('c');
    api.fetchCompanyLoops.mockResolvedValue(ok(payload([row({ notes: 'saved note' })])));
    const { result } = renderHook(() => useCompanyLoopsController());
    await waitFor(() => expect(result.current.saveStatus).toBe('saved'));

    api.saveCompanyLoopProgress.mockResolvedValue({ ok: false, status: 503, error: 'down' });
    act(() => result.current.toggleRoundCompleted('google', 'r2', 'junior'));
    await waitFor(() => expect(result.current.saveStatus).toBe('unsent'));
    expect(readCompanyLoopCopy('account:c').google?.completedRoundIds).toEqual(['r2']);
  });
});
