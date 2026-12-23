// @vitest-environment happy-dom
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import * as Y from 'yjs';
import { setPlatformFetchAudience } from '@/platform/api/platformClient';
import { ideaBoardMaps } from './ideaBoardDocument';
import { encodeProblemCanvas } from './problemCanvasDoc';
import { useProblemCanvasSync } from './useProblemCanvasSync';

const mocks = vi.hoisted(() => ({
  savesToAccount: true,
  signedIn: true,
  accountBlocked: false,
  fetch: vi.fn(),
  save: vi.fn(),
  openAuthDialog: vi.fn(),
}));

vi.mock('@/hooks/usePersonalizationAccess', () => ({
  usePersonalizationAccess: () => ({
    savesToAccount: mocks.savesToAccount,
    accountBlocked: mocks.accountBlocked,
    pending: false,
  }),
}));
vi.mock('@/platform/session/authContext', () => ({
  useAuthOptional: () =>
    mocks.signedIn
      ? { isAnonymous: false, userId: 'u1', configured: true, profile: { plan_id: 'pro' } }
      : { isAnonymous: true, userId: null, configured: true },
}));
vi.mock('@/platform/session/authDialogStore', () => ({
  openAuthDialog: (...args: unknown[]) => mocks.openAuthDialog(...args),
}));
vi.mock('./problemCanvasApi', () => ({
  fetchProblemCanvas: (...args: unknown[]) => mocks.fetch(...args),
  saveProblemCanvas: (...args: unknown[]) => mocks.save(...args),
}));

function addCard(doc: Y.Doc, id: string) {
  ideaBoardMaps(doc).notes.set(id, new Y.Map());
}

afterEach(() => {
  vi.useRealTimers();
  mocks.savesToAccount = true;
  mocks.signedIn = true;
  mocks.accountBlocked = false;
  mocks.fetch.mockReset();
  mocks.save.mockReset();
  mocks.openAuthDialog.mockReset();
});

describe('useProblemCanvasSync', () => {
  it('offers free account sign-in while keeping a guest canvas in this browser', () => {
    mocks.savesToAccount = false;
    mocks.signedIn = false;
    const doc = new Y.Doc();
    const { result } = renderHook(() => useProblemCanvasSync('two-sum', doc));
    expect(result.current).toMatchObject({ status: 'device', ready: true });
    expect(result.current.signIn).toBeTypeOf('function');
    result.current.signIn?.();
    expect(mocks.openAuthDialog).toHaveBeenCalledWith({ tab: 'signup', source: 'study-canvas' });
    expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it.each(['account saving disabled', 'account blocked'])(
    'keeps a signed-in canvas device-local when %s without offering signup',
    (reason) => {
      mocks.savesToAccount = reason === 'account blocked';
      mocks.accountBlocked = reason === 'account blocked';
      const doc = new Y.Doc();
      const { result } = renderHook(() => useProblemCanvasSync('two-sum', doc));
      expect(result.current).toMatchObject({ status: 'device', ready: true, signIn: null });
      expect(mocks.fetch).not.toHaveBeenCalled();
    },
  );

  it('merges the Pro account copy before the canvas is ready, then saves changes', async () => {
    const elsewhere = new Y.Doc();
    addCard(elsewhere, 'from-account');
    mocks.fetch.mockResolvedValue({
      ok: true,
      status: 200,
      data: { itemId: 'two-sum', update: encodeProblemCanvas(elsewhere), resetAt: null },
    });
    mocks.save.mockResolvedValue({ ok: true, status: 200, data: {} });
    const doc = new Y.Doc();
    const { result } = renderHook(() => useProblemCanvasSync('two-sum', doc));
    await waitFor(() => expect(result.current.ready).toBe(true));
    expect(ideaBoardMaps(doc).notes.has('from-account')).toBe(true);
    expect(result.current.status).toBe('saved');
    expect(result.current.signIn).toBeNull();
    expect(mocks.save).not.toHaveBeenCalled();

    act(() => addCard(doc, 'made-here'));
    await waitFor(() => expect(mocks.save).toHaveBeenCalledTimes(1), { timeout: 3000 });
    expect(mocks.save.mock.calls[0]![0]).toBe('two-sum');
  });

  it('merges a newer copy saved elsewhere instead of overwriting it', async () => {
    const elsewhere = new Y.Doc();
    addCard(elsewhere, 'other-device');
    mocks.fetch
      .mockResolvedValueOnce({ ok: false, status: 404, error: 'not found' })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: {
          itemId: 'two-sum',
          update: encodeProblemCanvas(elsewhere),
          updatedAt: '2026-10-24T10:00:00.123456Z',
          resetAt: null,
        },
      });
    mocks.save
      .mockResolvedValueOnce({ ok: false, status: 412, error: 'canvas changed' })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        data: { updatedAt: '2026-10-24T10:00:01.000001Z', resetAt: null },
      });
    const doc = new Y.Doc();
    addCard(doc, 'this-device');
    renderHook(() => useProblemCanvasSync('two-sum', doc));
    await waitFor(() => expect(mocks.save).toHaveBeenCalledTimes(2), { timeout: 3000 });
    expect(mocks.save.mock.calls[0]![2]).toMatchObject({ baseUpdatedAt: null });
    expect(mocks.save.mock.calls[1]![2]).toMatchObject({
      baseUpdatedAt: '2026-10-24T10:00:00.123456Z',
    });
    expect([...ideaBoardMaps(doc).notes.keys()].sort()).toEqual(['other-device', 'this-device']);
  });

  it('sends what is owed as soon as the network is back, not after the back-off', async () => {
    mocks.fetch.mockResolvedValue({ ok: false, status: 404, error: 'not found' });
    mocks.save
      .mockResolvedValueOnce({ ok: false, status: 0, error: 'offline' })
      .mockResolvedValue({ ok: true, status: 200, data: { updatedAt: 'now' } });
    const doc = new Y.Doc();
    const { result } = renderHook(() => useProblemCanvasSync('two-sum', doc));
    await waitFor(() => expect(result.current.ready).toBe(true));
    act(() => addCard(doc, 'offline-card'));
    await waitFor(() => expect(result.current.status).toBe('retrying'), { timeout: 3000 });
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    await waitFor(() => expect(result.current.status).toBe('saved'));
    expect(mocks.save).toHaveBeenCalledTimes(2);
  });

  it('falls back to this browser when the account refuses the save', async () => {
    mocks.fetch.mockResolvedValue({ ok: false, status: 404, error: 'not found' });
    mocks.save.mockResolvedValue({ ok: false, status: 402, error: 'pro' });
    const doc = new Y.Doc();
    addCard(doc, 'local');
    const { result } = renderHook(() => useProblemCanvasSync('two-sum', doc));
    await waitFor(() => expect(mocks.save).toHaveBeenCalled());
    await waitFor(() => expect(result.current.status).toBe('device'));
  });

  it('sends nothing for a canvas that was never laid out', async () => {
    mocks.fetch.mockResolvedValue({ ok: false, status: 404, error: 'not found' });
    const doc = new Y.Doc();
    const { result } = renderHook(() => useProblemCanvasSync('no-such-problem', doc));
    await waitFor(() => expect(result.current.ready).toBe(true));
    await new Promise((resolve) => setTimeout(resolve, 50));
    expect(mocks.save).not.toHaveBeenCalled();
  });

  it('says the account is full when the server refuses a canvas over the cap', async () => {
    mocks.fetch.mockResolvedValue({ ok: false, status: 404, error: 'not found' });
    mocks.save.mockResolvedValue({ ok: false, status: 409, error: 'canvas limit' });
    const doc = new Y.Doc();
    addCard(doc, 'local');
    const { result } = renderHook(() => useProblemCanvasSync('two-sum', doc));
    await waitFor(() => expect(result.current.status).toBe('account-full'));
  });

  it('saves at least every 30s while edits never pause', async () => {
    vi.useFakeTimers();
    mocks.fetch.mockResolvedValue({ ok: false, status: 404, error: 'not found' });
    mocks.save.mockResolvedValue({ ok: true, status: 200, data: { updatedAt: 'now' } });
    const doc = new Y.Doc();
    const { result } = renderHook(() => useProblemCanvasSync('two-sum', doc));
    await act(async () => {
      await vi.advanceTimersByTimeAsync(0);
    });
    expect(result.current.ready).toBe(true);
    for (let i = 0; i < 31; i++) {
      act(() => addCard(doc, `card-${i}`));
      await act(async () => {
        await vi.advanceTimersByTimeAsync(1000);
      });
    }
    expect(mocks.save).toHaveBeenCalledTimes(1);
  });

  it('flushes a pending save with keepalive when the tab is hidden', async () => {
    mocks.fetch.mockResolvedValue({ ok: false, status: 404, error: 'not found' });
    mocks.save.mockResolvedValue({ ok: true, status: 200, data: { updatedAt: 'now' } });
    const doc = new Y.Doc();
    const { result } = renderHook(() => useProblemCanvasSync('two-sum', doc));
    await waitFor(() => expect(result.current.ready).toBe(true));
    act(() => addCard(doc, 'last-edit'));
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    try {
      act(() => {
        document.dispatchEvent(new Event('visibilitychange'));
      });
    } finally {
      visibility.mockRestore();
    }
    expect(mocks.save).toHaveBeenCalledTimes(1);
    expect(mocks.save.mock.calls[0]![2]).toMatchObject({ keepalive: true });
  });

  it("never saves one account's canvas under the next account's session", async () => {
    setPlatformFetchAudience('user:a');
    mocks.fetch.mockResolvedValue({ ok: false, status: 404, error: 'not found' });
    mocks.save.mockResolvedValue({ ok: true, status: 200, data: { updatedAt: 'now' } });
    const docA = new Y.Doc();
    const { result, rerender } = renderHook(({ doc }) => useProblemCanvasSync('two-sum', doc), {
      initialProps: { doc: docA },
    });
    await waitFor(() => expect(result.current.ready).toBe(true));
    act(() => addCard(docA, 'account-a-card'));
    try {
      setPlatformFetchAudience('user:b');
      rerender({ doc: new Y.Doc() });
      expect(mocks.save).not.toHaveBeenCalled();
    } finally {
      setPlatformFetchAudience('anon');
    }
  });

  it('stays off in a live room', () => {
    const doc = new Y.Doc();
    const { result } = renderHook(() => useProblemCanvasSync('two-sum', doc, false));
    expect(result.current).toMatchObject({ status: 'device', ready: true, signIn: null });
    expect(mocks.fetch).not.toHaveBeenCalled();
  });

  it('immediately syncs an empty local reset and keeps retrying resetAt when server response omits it', async () => {
    const doc = new Y.Doc();
    doc.getMap('problem-canvas-v1').set('resetAt', 1700000000000);
    mocks.fetch.mockResolvedValue({
      ok: true,
      status: 200,
      data: { itemId: 'two-sum', update: encodeProblemCanvas(new Y.Doc()), resetAt: null },
    });
    mocks.save
      .mockResolvedValueOnce({ ok: true, status: 200, data: { resetAt: null } })
      .mockResolvedValueOnce({ ok: true, status: 200, data: { resetAt: 1700000000000 } });

    const { result, unmount } = renderHook(() => useProblemCanvasSync('two-sum', doc));
    await waitFor(() => expect(result.current.ready).toBe(true));
    await waitFor(() => expect(mocks.save).toHaveBeenCalledTimes(1));
    expect(mocks.save.mock.calls[0]![2]).toMatchObject({ reset: true });

    act(() => addCard(doc, 'after-reset'));
    await waitFor(() => expect(mocks.save).toHaveBeenCalledTimes(2), { timeout: 3000 });
    expect(mocks.save.mock.calls[1]![2]).toMatchObject({ reset: true });
    unmount();
    doc.destroy();
  });

  it('keeps the canvas on screen and saving when the session refreshes', async () => {
    mocks.fetch.mockResolvedValue({ ok: false, status: 404, error: 'not found' });
    mocks.save.mockResolvedValue({ ok: true, status: 200, data: {} });
    const doc = new Y.Doc();
    const seen: boolean[] = [];
    const { result } = renderHook(() => {
      const sync = useProblemCanvasSync('two-sum', doc);
      seen.push(sync.ready);
      return sync;
    });
    await waitFor(() => expect(result.current.ready).toBe(true));
    seen.length = 0;
    await act(async () => {
      currentAppRuntime().refreshAccountState();
      await new Promise((resolve) => setTimeout(resolve, 10));
    });
    expect(seen).not.toContain(false);
    expect(mocks.fetch).toHaveBeenCalledTimes(1);
  });
});
