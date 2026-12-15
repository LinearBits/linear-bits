/**
 * @vitest-environment happy-dom
 *
 * Collab tokens carry a short TTL. Capturing one as a static string meant the
 * provider replayed an expired token on every reconnect after that window, so a
 * dropped session never resynced.
 */
import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { acceptOptionalCollabToken, useYjsCanvasCollab } from './useYjsCanvasCollab';
import { resetJoinedRooms } from './joinedRooms';

const mocks = vi.hoisted(() => ({
  mints: 0,
  optional: false,
  configs: [] as {
    token?: unknown;
    awareness?: unknown;
    onStateless?: (data: { payload: string }) => void;
    onSynced?: () => void;
  }[],
  socketConfigs: [] as { maxAttempts?: number; autoConnect?: boolean }[],
  socketConnects: 0,
  providerAttaches: 0,
  socketDisconnects: 0,
  socketDestroys: 0,
}));

vi.mock('@hocuspocus/provider', () => ({
  HocuspocusProvider: class {
    constructor(config: { token?: unknown; onStateless?: (data: { payload: string }) => void }) {
      mocks.configs.push(config);
    }
    attach() {
      mocks.providerAttaches += 1;
    }
    destroy() {}
  },
  HocuspocusProviderWebsocket: class {
    webSocket = null;
    constructor(config: { maxAttempts?: number; autoConnect?: boolean }) {
      mocks.socketConfigs.push(config);
    }
    async connect() {
      mocks.socketConnects += 1;
    }
    disconnect() {
      mocks.socketDisconnects += 1;
    }
    destroy() {
      mocks.socketDestroys += 1;
    }
  },
}));

vi.mock('@/platform/api/learningApi', () => ({
  mintCollabToken: vi.fn(async () => {
    mocks.mints += 1;
    return {
      ok: true as const,
      status: 200,
      data: { token: `token-${mocks.mints}`, optional: mocks.optional },
    };
  }),
}));

/** Advance fake timers and let the mint promises (and their renders) settle. */
async function flushTimers(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
    await vi.advanceTimersByTimeAsync(0);
  });
}

async function connectedConfig() {
  renderHook(() => useYjsCanvasCollab({ roomId: 'room-1', isCollaborating: true, isHost: true }));
  await waitFor(() => expect(mocks.configs).toHaveLength(1));
  return mocks.configs[0]!;
}

describe('useYjsCanvasCollab token', () => {
  beforeEach(async () => {
    mocks.mints = 0;
    mocks.configs = [];
    mocks.socketConfigs = [];
    mocks.socketConnects = 0;
    mocks.providerAttaches = 0;
    mocks.socketDisconnects = 0;
    mocks.socketDestroys = 0;
    // Restores the factory implementation, so a test that overrides the mint
    // result does not leak into the next one.
    const { mintCollabToken } = await import('@/platform/api/learningApi');
    vi.mocked(mintCollabToken).mockReset();
    vi.stubEnv('VITE_HOCUSPOCUS_URL', 'ws://localhost:1234');
    resetJoinedRooms();
  });

  // A reload of a room this device already synced must not stage on the prep
  // board: the room is seeded, and what the device copy holds never reaches it.
  it('reports a room this device synced before as a rejoin', async () => {
    const first = renderHook(() =>
      useYjsCanvasCollab({ roomId: 'interview:s1', isCollaborating: true, isHost: true }),
    );
    await waitFor(() => expect(mocks.configs).toHaveLength(1));
    expect(first.result.current.rejoin).toBe(false);
    act(() => mocks.configs[0]?.onSynced?.());
    expect(first.result.current.synced).toBe(true);
    // Still this visit's first entry: the board it seeded stays on screen.
    expect(first.result.current.rejoin).toBe(false);
    first.unmount();

    const again = renderHook(() =>
      useYjsCanvasCollab({ roomId: 'interview:s1', isCollaborating: true, isHost: true }),
    );
    expect(again.result.current.rejoin).toBe(true);
    // Each mount's lazy imports settle before the next starts (an overlapping
    // first import() can resolve to the unmocked module).
    await waitFor(() => expect(mocks.configs).toHaveLength(2));
    again.unmount();
    const other = renderHook(() =>
      useYjsCanvasCollab({ roomId: 'interview:s2', isCollaborating: true, isHost: true }),
    );
    expect(other.result.current.rejoin).toBe(false);
    await waitFor(() => expect(mocks.configs).toHaveLength(3));
    other.unmount();
  });

  // Presence rides the relay. A default Awareness per transport kept a timer,
  // re-broadcast every 15 s, and left a listener on the long-lived document.
  it('builds each transport without a Yjs awareness', async () => {
    const config = await connectedConfig();
    expect(config.awareness).toBeNull();
  });

  it('mints a fresh token per handshake instead of freezing the first one', async () => {
    const config = await connectedConfig();
    expect(typeof config.token).toBe('function');
    const getToken = config.token as () => Promise<string>;
    // First handshake reuses the mint that gated the connect; later ones (a
    // reconnect after the TTL lapsed) must go back for a new token.
    expect(await getToken()).toBe('token-1');
    expect(await getToken()).toBe('token-2');
  });

  it('owns a bounded socket and exposes an explicit retry after it stops', async () => {
    const { result, unmount } = renderHook(() =>
      useYjsCanvasCollab({ roomId: 'room-retry', isCollaborating: true, isHost: true }),
    );
    await waitFor(() => expect(mocks.socketConnects).toBe(1));
    expect(mocks.providerAttaches).toBe(1);
    expect(mocks.socketConfigs[0]).toMatchObject({ autoConnect: false, maxAttempts: 5 });

    act(() => result.current.retry());
    await waitFor(() => expect(mocks.socketConnects).toBe(2));
    expect(mocks.providerAttaches).toBe(1);

    unmount();
    expect(mocks.socketDestroys).toBe(1);
  });

  it('surfaces persistence failures until the server reports recovery', async () => {
    const { result } = renderHook(() =>
      useYjsCanvasCollab({ roomId: 'room-persistence', isCollaborating: true, isHost: true }),
    );
    await waitFor(() => expect(mocks.configs).toHaveLength(1));

    act(() => {
      mocks.configs[0]?.onStateless?.({
        payload: JSON.stringify({ type: 'persistence-error', detail: 'private database detail' }),
      });
    });
    expect(result.current.persistenceError).toMatch(/temporarily unavailable/i);
    expect(result.current.persistenceError).not.toContain('private database detail');

    act(() => {
      mocks.configs[0]?.onStateless?.({
        payload: JSON.stringify({ type: 'persistence-recovered' }),
      });
    });
    expect(result.current.persistenceError).toBeNull();
  });

  // An oversized board is never retried: "automatic retries continue" was the
  // wrong story, and the room has to remove content for saving to resume.
  it('tells the room a board too large to save needs content removed', async () => {
    const { result } = renderHook(() =>
      useYjsCanvasCollab({ roomId: 'room-too-large', isCollaborating: true, isHost: true }),
    );
    await waitFor(() => expect(mocks.configs).toHaveLength(1));

    act(() => {
      mocks.configs[0]?.onStateless?.({
        payload: JSON.stringify({ type: 'persistence-error', reason: 'document-too-large' }),
      });
    });
    expect(result.current.persistenceError).toMatch(/too large/i);
    expect(result.current.persistenceError).not.toMatch(/retries continue/i);
  });

  // The interview waiting room 403s until the host clicks Admit. That used to be
  // terminal: approval only reached the guest if they reloaded the page.
  it('re-mints after an admission 403 and connects once the host admits', async () => {
    vi.useFakeTimers();
    try {
      const { mintCollabToken } = await import('@/platform/api/learningApi');
      vi.mocked(mintCollabToken).mockResolvedValueOnce({
        ok: false,
        status: 403,
        error: 'waiting for host approval',
      } as Awaited<ReturnType<typeof mintCollabToken>>);
      const { result } = renderHook(() =>
        useYjsCanvasCollab({
          roomId: 'interview:s1',
          isCollaborating: true,
          isHost: false,
          guestToken: 'tok',
        }),
      );
      await flushTimers(0);
      expect(result.current.admissionPending).toBe(true);
      expect(result.current.status).toBe('disconnected');
      expect(result.current.doc).toBeNull();
      expect(mocks.configs).toHaveLength(0);

      await flushTimers(5000);
      expect(result.current.admissionPending).toBe(false);
      expect(mocks.configs).toHaveLength(1);
      expect(result.current.doc).not.toBeNull();

      // Bounded: an admitted guest stops the waiting-room polling.
      await flushTimers(60_000);
      expect(mocks.configs).toHaveLength(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('stops re-minting after the bounded admission retries are spent', async () => {
    vi.useFakeTimers();
    try {
      const { mintCollabToken } = await import('@/platform/api/learningApi');
      vi.mocked(mintCollabToken).mockResolvedValue({
        ok: false,
        status: 403,
        error: 'waiting for host approval',
      } as Awaited<ReturnType<typeof mintCollabToken>>);
      const { result } = renderHook(() =>
        useYjsCanvasCollab({
          roomId: 'interview:s2',
          isCollaborating: true,
          isHost: false,
          guestToken: 'tok',
        }),
      );
      // One mint on mount + 360 bounded retries at 5s, then it gives up.
      await flushTimers(40 * 60_000);
      expect(vi.mocked(mintCollabToken).mock.calls.length).toBe(361);
      expect(mocks.configs).toHaveLength(0);
      // With no retry scheduled, the waiting-room banner must stop promising
      // auto-join and fall back to the reload-to-reconnect copy.
      expect(result.current.admissionPending).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  // The interview guest gate retries the room every few seconds, but only while
  // the relay has given up — and the relay refuses an unadmitted guest, so the
  // document transport is not running then. That retry must find nothing here:
  // no mint, and no fresh admission budget for the poll above.
  it('ignores the waiting room retry while the relay is out of the room', async () => {
    vi.useFakeTimers();
    try {
      const { mintCollabToken } = await import('@/platform/api/learningApi');
      vi.mocked(mintCollabToken).mockResolvedValue({
        ok: false,
        status: 403,
        error: 'waiting for host approval',
      } as Awaited<ReturnType<typeof mintCollabToken>>);
      const { result } = renderHook(() =>
        useYjsCanvasCollab({
          roomId: 'interview:s3',
          isCollaborating: false,
          isHost: false,
          guestToken: 'tok',
        }),
      );
      for (let tick = 0; tick < 120; tick += 1) {
        act(() => result.current.retry());
        await flushTimers(5000);
      }
      expect(mintCollabToken).not.toHaveBeenCalled();
      expect(mocks.configs).toHaveLength(0);
      expect(result.current.status).toBe('idle');
      expect(result.current.admissionPending).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });

  // A kicked guest got the waiting-room 403 and re-minted every 5 s for half an
  // hour under a banner promising auto-join.
  it('stops asking once the host has removed the guest', async () => {
    vi.useFakeTimers();
    const { mintCollabToken } = await import('@/platform/api/learningApi');
    vi.mocked(mintCollabToken).mockImplementation(async () => {
      mocks.mints += 1;
      return { ok: false as const, status: 403, error: 'removed from the interview' };
    });
    const { result } = renderHook(() =>
      useYjsCanvasCollab({
        roomId: 'interview:s1',
        isCollaborating: true,
        isHost: false,
        guestToken: 'tok',
      }),
    );
    await flushTimers(0);
    expect(result.current.kicked).toBe(true);
    expect(result.current.admissionPending).toBe(false);
    expect(result.current.lockPending).toBe(false);
    expect(result.current.status).toBe('disconnected');
    expect(result.current.doc).toBeNull();

    await flushTimers(10 * 60_000);
    expect(mocks.mints).toBe(1);
    expect(mocks.configs).toHaveLength(0);
    vi.useRealTimers();
  });

  // Reviewing an ended interview minted against a room that no longer resolves
  // (404) and read as "sync is offline — retry" over the debrief.
  it('treats an ended session as terminal with no recovery scheduled', async () => {
    vi.useFakeTimers();
    const { mintCollabToken } = await import('@/platform/api/learningApi');
    vi.mocked(mintCollabToken).mockImplementation(async () => {
      mocks.mints += 1;
      return { ok: false as const, status: 404, error: 'not found' };
    });
    const { result } = renderHook(() =>
      useYjsCanvasCollab({ roomId: 'interview:s1', isCollaborating: true, isHost: true }),
    );
    await flushTimers(0);
    expect(result.current.ended).toBe(true);
    expect(result.current.kicked).toBe(false);
    expect(result.current.admissionPending).toBe(false);
    expect(result.current.status).toBe('disconnected');

    await flushTimers(10 * 60_000);
    expect(mocks.mints).toBe(1);
    vi.useRealTimers();
  });

  // A freeform room's 404 (an unknown or legacy short code) is no interview:
  // "Interview ended… nothing you change is shared with the candidate" was the
  // wrong story for a collaboration board.
  it("does not call a freeform room's 404 an ended interview", async () => {
    vi.useFakeTimers();
    const { mintCollabToken } = await import('@/platform/api/learningApi');
    vi.mocked(mintCollabToken).mockImplementation(async () => {
      mocks.mints += 1;
      return { ok: false as const, status: 404, error: 'not found' };
    });
    const { result } = renderHook(() =>
      useYjsCanvasCollab({ roomId: 'ABC123', isCollaborating: true, isHost: true }),
    );
    await flushTimers(0);
    expect(result.current.ended).toBe(false);
    expect(result.current.status).toBe('disconnected');
    vi.useRealTimers();
  });

  it('pauses the admission poll while the tab is hidden and asks again on return', async () => {
    vi.useFakeTimers();
    const { mintCollabToken } = await import('@/platform/api/learningApi');
    vi.mocked(mintCollabToken).mockImplementation(async () => {
      mocks.mints += 1;
      return { ok: false as const, status: 403, error: 'waiting for host approval' };
    });
    let visibility: DocumentVisibilityState = 'visible';
    const spy = vi.spyOn(document, 'visibilityState', 'get').mockImplementation(() => visibility);
    try {
      const { result } = renderHook(() =>
        useYjsCanvasCollab({
          roomId: 'interview:s1',
          isCollaborating: true,
          isHost: false,
          guestToken: 'tok',
        }),
      );
      await flushTimers(0);
      expect(result.current.admissionPending).toBe(true);
      expect(mocks.mints).toBe(1);

      // Hidden past the grace: the poll stops instead of ticking a background tab.
      visibility = 'hidden';
      act(() => document.dispatchEvent(new Event('visibilitychange')));
      await flushTimers(30_000);
      const mintsWhenPaused = mocks.mints;
      await flushTimers(60_000);
      expect(mocks.mints).toBe(mintsWhenPaused);
      expect(result.current.admissionPending).toBe(true);

      // Shown again: the mint that came due while hidden runs now.
      visibility = 'visible';
      act(() => document.dispatchEvent(new Event('visibilitychange')));
      await flushTimers(0);
      expect(mocks.mints).toBe(mintsWhenPaused + 1);
      // …and the poll is back on its cadence.
      await flushTimers(5000);
      expect(mocks.mints).toBe(mintsWhenPaused + 2);
    } finally {
      spy.mockRestore();
      vi.useRealTimers();
    }
  });

  it('treats optional empty tokens as local-dev only', () => {
    expect(acceptOptionalCollabToken(true, true)).toBe(true);
    expect(acceptOptionalCollabToken(true, false)).toBe(false);
    expect(acceptOptionalCollabToken(false, true)).toBe(false);
    expect(acceptOptionalCollabToken(undefined, true)).toBe(false);
  });

  it('still refuses to connect when the mint fails and auth is required', async () => {
    const { mintCollabToken } = await import('@/platform/api/learningApi');
    vi.mocked(mintCollabToken).mockResolvedValueOnce({
      ok: false,
      status: 401,
      error: 'nope',
      data: null,
    } as Awaited<ReturnType<typeof mintCollabToken>>);
    const { result } = renderHook(() =>
      useYjsCanvasCollab({ roomId: 'room-2', isCollaborating: true, isHost: true }),
    );
    await waitFor(() => expect(result.current.status).toBe('disconnected'));
    expect(mocks.configs).toHaveLength(0);
    // The doc must go with it: consumers treat a non-null doc as the live
    // transport and would write a whole session into a document that never syncs.
    expect(result.current.doc).toBeNull();
  });
});
