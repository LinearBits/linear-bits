/**
 * @vitest-environment happy-dom
 */
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { createTestRuntime } from '@/lib/runtime/createAppRuntime';

const mocks = vi.hoisted(() => ({ platformFetchResult: vi.fn(), platformSyncRequest: vi.fn() }));

vi.mock('./platformClient', () => ({
  dropSupersededUnloadFlushes: vi.fn(),
  platformFetchResult: mocks.platformFetchResult,
  platformSyncRequest: mocks.platformSyncRequest,
}));

import {
  deleteInterviewSession,
  endInterviewSession,
  getInterviewSession,
  listInterviewSessionsResult,
  normalizeInterviewSettings,
  readInterviewSettingsMirror,
  reopenInterviewSession,
  requestInterviewAdmission,
  rotateInterviewToken,
  saveInterviewSessionPatch,
  saveInterviewSettings,
  setInterviewSessionArchived,
  updateInterviewSession,
  writeInterviewSettingsMirror,
} from './interviewApi';
import {
  __resetInterviewVersionsForTests,
  latestInterviewVersion,
  noteInterviewVersion,
} from './interviewVersions';

const SETTINGS = {
  hideHints: false,
  hideSolutions: true,
  guestCanEditBoard: false,
  guestCanEditCode: true,
  guestCanMoveNodes: true,
};

beforeEach(() => {
  __resetInterviewVersionsForTests();
  localStorage.clear();
  mocks.platformFetchResult.mockReset();
  mocks.platformSyncRequest.mockReset();
});

describe('normalizeInterviewSettings', () => {
  it('returns null for non-objects', () => {
    expect(normalizeInterviewSettings(null)).toBeNull();
    expect(normalizeInterviewSettings(undefined)).toBeNull();
    expect(normalizeInterviewSettings('yes')).toBeNull();
    expect(normalizeInterviewSettings(7)).toBeNull();
  });

  it('fills hide defaults and keeps only boolean guest fields', () => {
    expect(normalizeInterviewSettings({})).toEqual({ hideHints: true, hideSolutions: true });
    expect(
      normalizeInterviewSettings({
        hideHints: 'nope',
        guestCanEditBoard: false,
        guestCanMoveNodes: 1,
      }),
    ).toEqual({ hideHints: true, hideSolutions: true, guestCanEditBoard: false });
  });

  it('passes a complete settings object through unchanged', () => {
    expect(normalizeInterviewSettings(SETTINGS)).toEqual(SETTINGS);
  });
});

describe('settings mirror', () => {
  it('round-trips per session id', () => {
    writeInterviewSettingsMirror('s1', SETTINGS);
    expect(readInterviewSettingsMirror('s1')).toEqual(SETTINGS);
    expect(readInterviewSettingsMirror('s2')).toBeNull();
  });

  it('ignores corrupt stored values', () => {
    localStorage.setItem('linear-pad:interview:settings:s1', '{not json');
    expect(readInterviewSettingsMirror('s1')).toBeNull();
    localStorage.setItem('linear-pad:interview:settings:s1', '"a string"');
    expect(readInterviewSettingsMirror('s1')).toBeNull();
  });
});

describe('updateInterviewSession settings persistence', () => {
  it('mirrors settings and restores them when the server drops the field', async () => {
    mocks.platformFetchResult.mockResolvedValue({
      ok: true,
      status: 200,
      data: { id: 's1', title: 'Loop' },
    });
    const res = await updateInterviewSession('s1', { settings: SETTINGS });
    expect(readInterviewSettingsMirror('s1')).toEqual(SETTINGS);
    expect(res.ok && res.data?.settings).toEqual(SETTINGS);
    const body = JSON.parse(
      (mocks.platformFetchResult.mock.calls[0]?.[1] as RequestInit).body as string,
    );
    expect(body.settings).toEqual(SETTINGS);
  });

  it('keeps the mirror even when the request fails, and reports the failure', async () => {
    mocks.platformFetchResult.mockResolvedValue({ ok: false, status: 500, error: 'boom' });
    await expect(saveInterviewSettings('s2', SETTINGS)).resolves.toBe(false);
    expect(readInterviewSettingsMirror('s2')).toEqual(SETTINGS);
  });

  it('reports success when the backend accepts the patch', async () => {
    mocks.platformFetchResult.mockResolvedValue({
      ok: true,
      status: 200,
      data: { id: 's3', settings: SETTINGS },
    });
    await expect(saveInterviewSettings('s3', SETTINGS)).resolves.toBe(true);
  });
});

describe('saveInterviewSessionPatch', () => {
  it('asks for a minimal response and accepts an old server echoing the full session', async () => {
    mocks.platformFetchResult.mockResolvedValue({
      ok: true,
      status: 200,
      data: { id: 's1', title: 'Loop', canvas: { big: true } },
    });
    const res = await saveInterviewSessionPatch('s1', { notes: 'n' });
    expect(res.ok).toBe(true);
    const [path, init] = mocks.platformFetchResult.mock.calls[0] as [string, RequestInit];
    expect(path).toBe('/api/interviews/s1?return=minimal');
    expect(init.method).toBe('PATCH');
    expect(init.keepalive).toBeUndefined();
  });

  // The sync request measures the body in bytes against the keepalive budget,
  // and stashes an oversized one for replay (platformClient.test).
  it('sends a page-hide flush as a sync request, whatever its size', async () => {
    mocks.platformSyncRequest.mockResolvedValue({
      ok: true,
      retryable: false,
      status: 200,
      code: 'synced',
    });
    const patch = { notes: 'é'.repeat(40_000) };
    const res = await saveInterviewSessionPatch('s1', patch, { keepalive: true });
    expect(res).toEqual({ ok: true, status: 200, data: null });
    expect(mocks.platformFetchResult).not.toHaveBeenCalled();
    const [path, init] = mocks.platformSyncRequest.mock.calls[0] as [string, RequestInit];
    expect(path).toBe('/api/interviews/s1?return=minimal');
    expect(init).toMatchObject({ method: 'PATCH', keepalive: true });
  });

  it('keeps the status of a refused page-hide flush (409: the session is sealed)', async () => {
    mocks.platformSyncRequest.mockResolvedValue({
      ok: false,
      retryable: false,
      status: 409,
      code: 'conflict',
    });
    const res = await saveInterviewSessionPatch('s1', { notes: 'n' }, { keepalive: true });
    expect(res).toMatchObject({ ok: false, status: 409 });
  });
});

describe('full-session reads', () => {
  it('prefers server settings over the mirror', async () => {
    writeInterviewSettingsMirror('s1', SETTINGS);
    const serverSettings = { ...SETTINGS, guestCanEditBoard: true };
    mocks.platformFetchResult.mockResolvedValue({
      ok: true,
      status: 200,
      data: { id: 's1', settings: serverSettings },
    });
    const res = await getInterviewSession('s1');
    expect(res.ok && res.data?.settings).toEqual(serverSettings);
  });

  it('falls back to the mirror when the server omits settings', async () => {
    writeInterviewSettingsMirror('s1', SETTINGS);
    mocks.platformFetchResult.mockResolvedValue({
      ok: true,
      status: 200,
      data: { id: 's1' },
    });
    const res = await getInterviewSession('s1');
    expect(res.ok && res.data?.settings).toEqual(SETTINGS);
  });

  it('leaves settings absent when neither source has them', async () => {
    mocks.platformFetchResult.mockResolvedValue({
      ok: true,
      status: 200,
      data: { id: 's1' },
    });
    const res = await getInterviewSession('s1');
    expect(res.ok && res.data?.settings).toBeUndefined();
  });

  it('applies the mirror on reopen so resumed sessions keep host choices', async () => {
    writeInterviewSettingsMirror('s1', SETTINGS);
    mocks.platformFetchResult.mockResolvedValue({
      ok: true,
      status: 200,
      data: { id: 's1', status: 'active' },
    });
    const res = await reopenInterviewSession('s1');
    expect(res.ok && res.data?.settings).toEqual(SETTINGS);
  });

  it('explains how to free an active board slot when reopening hits the limit', async () => {
    mocks.platformFetchResult.mockResolvedValue({
      ok: false,
      status: 402,
      error: 'usage limit reached',
      usageLimit: { key: 'interview_boards', limit: 1, period: 'never' },
    });
    await expect(reopenInterviewSession('s1')).resolves.toMatchObject({
      ok: false,
      status: 402,
      error: 'You’ve reached your active board limit. End an active board to reopen this one.',
    });
  });

  it('still returns ok:false when the fetch fails', async () => {
    mocks.platformFetchResult.mockResolvedValue({ ok: false, status: 500, error: 'boom' });
    await expect(getInterviewSession('s1')).resolves.toEqual({
      ok: false,
      status: 500,
      error: 'boom',
    });
  });
});

// Nothing used to create the pending participant row, so the collab-document
// admission gate 403'd every guest and the host roster had nobody to admit.
describe('requestInterviewAdmission', () => {
  it('posts the display name to the session join-request endpoint', async () => {
    mocks.platformFetchResult.mockResolvedValue({
      ok: true,
      status: 200,
      data: { profileId: 'p1', role: 'guest', admissionStatus: 'pending', displayName: 'Ada' },
    });
    const res = await requestInterviewAdmission('tok en/1', 'Ada');
    expect(mocks.platformFetchResult).toHaveBeenCalledWith(
      '/api/interviews/token/tok%20en%2F1/join-request',
      { method: 'POST', body: JSON.stringify({ displayName: 'Ada' }) },
    );
    expect(res.ok && res.data?.admissionStatus).toBe('pending');
  });
});

describe('interview session paths', () => {
  it('keeps a crafted session id inside its own path segment', async () => {
    mocks.platformFetchResult.mockResolvedValue({ ok: false, status: 404, error: 'not found' });
    mocks.platformSyncRequest.mockResolvedValue({ ok: false, status: 404, code: 'not_found' });
    const id = '../prep-plans/p1?x=';
    const enc = '..%2Fprep-plans%2Fp1%3Fx%3D';
    await getInterviewSession(id);
    await updateInterviewSession(id, { title: 't' });
    await saveInterviewSessionPatch(id, { title: 't' });
    await saveInterviewSessionPatch(id, { title: 't' }, { keepalive: true });
    await endInterviewSession(id);
    await reopenInterviewSession(id);
    await deleteInterviewSession(id);
    await rotateInterviewToken(id);
    await setInterviewSessionArchived(id, true);
    await setInterviewSessionArchived(id, false);
    expect(mocks.platformFetchResult.mock.calls.map(([path]) => path)).toEqual([
      `/api/interviews/${enc}`,
      `/api/interviews/${enc}`,
      `/api/interviews/${enc}?return=minimal`,
      `/api/interviews/${enc}/end`,
      `/api/interviews/${enc}/reopen`,
      `/api/interviews/${enc}`,
      `/api/interviews/${enc}/rotate-token`,
      `/api/interviews/${enc}/archive`,
      `/api/interviews/${enc}/restore`,
    ]);
    expect(mocks.platformSyncRequest.mock.calls[0]?.[0]).toBe(
      `/api/interviews/${enc}?return=minimal`,
    );
  });
});

describe('listInterviewSessionsResult archive view', () => {
  it('asks for the archived side and reads its count', async () => {
    mocks.platformFetchResult.mockResolvedValue({
      ok: true,
      status: 200,
      data: { items: [], total: 0, limit: 25, offset: 0, activeCount: 2, archivedCount: 3 },
    });
    const working = await listInterviewSessionsResult({ limit: 25, offset: 0 });
    const archived = await listInterviewSessionsResult({ limit: 25, offset: 0, archived: true });
    expect(mocks.platformFetchResult.mock.calls.map(([path]) => path)).toEqual([
      '/api/interviews?limit=25&offset=0',
      '/api/interviews?limit=25&offset=0&archived=1',
    ]);
    expect(working).toMatchObject({ ok: true, activeCount: 2, archivedCount: 3 });
    expect(archived).toMatchObject({ ok: true, archivedCount: 3 });
  });
});

// The tab's version (sent as expectedUpdatedAt by the console's notes save)
// moves only to versions whose content this tab knows: a write the server
// checked against the version it named, or an unversioned write (the board
// autosave) that replaced exactly the version the tab already knew.
describe('session version seen by this tab', () => {
  const ack = (updatedAt: string, previousUpdatedAt?: string) => ({
    ok: true,
    status: 200,
    data: { id: 's1', updatedAt, ...(previousUpdatedAt ? { previousUpdatedAt } : {}) },
  });

  it('advances on a versioned write and never moves back', async () => {
    const runtime = createTestRuntime();
    noteInterviewVersion('s1', '2026-11-03T10:00:04Z', runtime);
    mocks.platformFetchResult.mockResolvedValueOnce(ack('2026-11-03T10:00:05.000002Z'));
    await saveInterviewSessionPatch(
      's1',
      {
        notes: 'n',
        expectedUpdatedAt: '2026-11-03T10:00:04Z',
      },
      { runtime },
    );
    expect(latestInterviewVersion('s1', runtime)).toBe('2026-11-03T10:00:05.000002Z');

    // A late ack for an older write (same millisecond, earlier microsecond).
    mocks.platformFetchResult.mockResolvedValueOnce(ack('2026-11-03T10:00:05.000001Z'));
    await saveInterviewSessionPatch(
      's1',
      {
        notes: 'm',
        expectedUpdatedAt: '2026-11-03T10:00:04Z',
      },
      { runtime },
    );
    expect(latestInterviewVersion('s1', runtime)).toBe('2026-11-03T10:00:05.000002Z');
  });

  it('advances on an unversioned write that replaced the known version', async () => {
    const runtime = createTestRuntime();
    noteInterviewVersion('s1', '2026-11-03T10:00:05.000002Z', runtime);
    mocks.platformFetchResult.mockResolvedValueOnce(
      ack('2026-11-03T10:00:06Z', '2026-11-03T10:00:05.000002Z'),
    );
    await saveInterviewSessionPatch('s1', { canvas: { nodes: [] } }, { runtime });
    expect(latestInterviewVersion('s1', runtime)).toBe('2026-11-03T10:00:06Z');

    // Same instant, written with a different number of fraction digits.
    mocks.platformSyncRequest.mockResolvedValueOnce({
      ok: true,
      status: 200,
      code: 'synced',
      value: {
        id: 's1',
        updatedAt: '2026-11-03T10:00:07Z',
        previousUpdatedAt: '2026-11-03T10:00:06.000Z',
      },
    });
    await saveInterviewSessionPatch('s1', { timeline: [] }, { keepalive: true, runtime });
    expect(latestInterviewVersion('s1', runtime)).toBe('2026-11-03T10:00:07Z');

    mocks.platformFetchResult.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: {
        id: 's1',
        updatedAt: '2026-11-03T10:00:08Z',
        previousUpdatedAt: '2026-11-03T10:00:07Z',
        settings: null,
      },
    });
    await updateInterviewSession('s1', { canvasLocked: true }, runtime);
    expect(latestInterviewVersion('s1', runtime)).toBe('2026-11-03T10:00:08Z');
  });

  // The hole: another device saved notes (V1) after this tab read V0; this tab's
  // board autosave then landed on V1. Adopting its answer let this tab's stale
  // notes go out as "built on V2" and overwrite the other device's notes.
  it('does not adopt an unversioned write that spanned another writer', async () => {
    const runtime = createTestRuntime();
    noteInterviewVersion('s1', '2026-11-03T10:00:00Z', runtime);
    mocks.platformFetchResult.mockResolvedValueOnce(
      ack('2026-11-03T10:00:09Z', '2026-11-03T10:00:05Z'),
    );
    await saveInterviewSessionPatch('s1', { canvas: { nodes: [] } }, { runtime });
    expect(latestInterviewVersion('s1', runtime)).toBe('2026-11-03T10:00:00Z');

    // An answer that names no replaced version (older server) adopts nothing either.
    mocks.platformFetchResult.mockResolvedValueOnce(ack('2026-11-03T10:00:10Z'));
    await saveInterviewSessionPatch('s1', { canvas: { nodes: [] } }, { runtime });
    expect(latestInterviewVersion('s1', runtime)).toBe('2026-11-03T10:00:00Z');
  });

  it('does not advance on a failed write, a read nobody merged, or an unknown base', async () => {
    const runtime = createTestRuntime();
    mocks.platformFetchResult.mockResolvedValueOnce({ ok: false, status: 503, error: 'down' });
    await saveInterviewSessionPatch('s2', { notes: 'x' }, { runtime });
    mocks.platformFetchResult.mockResolvedValueOnce({
      ok: true,
      status: 200,
      data: { id: 's2', updatedAt: '2026-11-03T10:00:00Z' },
    });
    await getInterviewSession('s2');
    mocks.platformFetchResult.mockResolvedValueOnce(
      ack('2026-11-03T10:00:01Z', '2026-11-03T10:00:00Z'),
    );
    await saveInterviewSessionPatch('s2', { canvas: {} }, { runtime });
    expect(latestInterviewVersion('s2', runtime)).toBeNull();
  });
});
