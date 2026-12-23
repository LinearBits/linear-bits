// @vitest-environment happy-dom
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { Credential } from '@linearbits/shared/api/credentialsApi';

const list = vi.hoisted(() => ({
  resolve: null as null | ((value: { ok: true; data: Credential[] }) => void),
}));
vi.mock('@linearbits/shared/api/credentialsApi', () => ({
  listCredentials: () =>
    new Promise((resolve) => {
      list.resolve = resolve;
    }),
}));

import { createElement, type ReactNode } from 'react';
import { renderHook } from '@testing-library/react';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';
import { RuntimeProvider } from '@/lib/runtime/RuntimeContext';
import {
  loadClaimedCredentials,
  recordClaimedCredential,
  resetClaimedCredentialsForTests,
  useClaimedCredentials,
} from './claimedCredentialsStore';

function award(subjectId: string): Credential {
  return {
    id: `cred-${subjectId}`,
    profileId: 'learner-1',
    subjectKind: 'certification',
    subjectId,
    contentVersion: 'v1',
    status: 'issued',
    publicSlug: `slug-${subjectId}`,
    verifyPath: `/verify/slug-${subjectId}`,
    signingKeyId: 'k1',
    issuedAt: '2026-10-20T10:00:00Z',
  };
}

describe('claimedCredentialsStore', () => {
  const runtime = createTestRuntime();
  const wrapper = ({ children }: { children: ReactNode }) =>
    createElement(RuntimeProvider, { runtime, children });

  afterEach(() => {
    resetClaimedCredentialsForTests(runtime);
  });

  it('keeps a claim issued while an older list read was still out', async () => {
    const load = loadClaimedCredentials(runtime, 'learner-1', { force: true });
    recordClaimedCredential(runtime, 'learner-1', award('dsa-foundations'));
    // The list was read before the claim committed, so it does not carry it.
    list.resolve?.({ ok: true, data: [award('dsa-practitioner')] });
    await load;

    const { result } = renderHook(() => useClaimedCredentials('learner-1'), { wrapper });
    expect(result.current.phase).toBe('ready');
    expect(Object.keys(result.current.byId).sort()).toEqual([
      'dsa-foundations',
      'dsa-practitioner',
    ]);
  });

  it('keeps a revoked award available for display outside the active award index', async () => {
    const load = loadClaimedCredentials(runtime, 'learner-1', { force: true });
    list.resolve?.({ ok: true, data: [award('dsa-foundations'), award('dsa-practitioner')] });
    await load;

    recordClaimedCredential(runtime, 'learner-1', {
      ...award('dsa-foundations'),
      status: 'revoked',
    });

    const { result } = renderHook(() => useClaimedCredentials('learner-1'), { wrapper });
    expect(Object.keys(result.current.byId)).toEqual(['dsa-practitioner']);
    expect(result.current.credentials).toContainEqual({
      ...award('dsa-foundations'),
      status: 'revoked',
    });
  });
});
