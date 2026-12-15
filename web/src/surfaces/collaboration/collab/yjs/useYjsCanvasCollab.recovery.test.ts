/**
 * @vitest-environment happy-dom
 *
 * The shared document used to live exactly as long as one connection, and a
 * connection the server ended at the document level was never rebuilt:
 *
 * - a dropped socket destroyed the Y.Doc, so the reconnect started from an
 *   empty one and whoever wrote first replaced the room's panels;
 * - a board lock closes a guest's document on a websocket that stays open, and
 *   nothing asked again after the unlock — Retry called `socket.connect()`,
 *   which returns at once on an open socket, and the room sat on `connecting`;
 * - a first mint refused with "canvas is locked" was terminal.
 */
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { collabRetryDelayMs, useYjsCanvasCollab } from './useYjsCanvasCollab';

interface ProviderConfig {
  document: unknown;
  token: () => Promise<string>;
  onSynced: () => void;
  onClose: () => void;
  onDisconnect: () => void;
  onAuthenticationFailed: (data: { reason: string }) => void;
}

const mocks = vi.hoisted(() => ({
  configs: [] as unknown[],
  providerDestroys: 0,
  socketConnects: 0,
  socketDestroys: 0,
  /** Whether the websocket under the provider is open (a document-level close keeps it so). */
  socketOpen: false,
  /** The next socket start runs out of attempts. */
  connectFails: false,
  sockets: [] as { connect: () => Promise<unknown> }[],
}));

vi.mock('@hocuspocus/provider', () => ({
  HocuspocusProvider: class {
    constructor(config: unknown) {
      mocks.configs.push(config);
    }
    attach() {}
    destroy() {
      mocks.providerDestroys += 1;
    }
  },
  HocuspocusProviderWebsocket: class {
    constructor() {
      mocks.sockets.push(this);
    }
    get webSocket() {
      return mocks.socketOpen ? { readyState: WebSocket.OPEN } : null;
    }
    async connect() {
      mocks.socketConnects += 1;
      if (mocks.connectFails) throw new Error('max attempts');
    }
    disconnect() {}
    destroy() {
      mocks.socketDestroys += 1;
    }
  },
}));

vi.mock('@/platform/api/learningApi', () => ({ mintCollabToken: vi.fn() }));

const LOCKED = { ok: false, status: 403, error: 'interview canvas is locked' };

async function mintMock() {
  const { mintCollabToken } = await import('@/platform/api/learningApi');
  return vi.mocked(mintCollabToken);
}

function config(index: number): ProviderConfig {
  return mocks.configs[index] as ProviderConfig;
}

async function flushTimers(ms: number) {
  await act(async () => {
    await vi.advanceTimersByTimeAsync(ms);
    await vi.advanceTimersByTimeAsync(0);
  });
}

function mount(props: { isHost?: boolean; locked?: boolean; guestToken?: string } = {}) {
  return renderHook(
    (p: { locked?: boolean }) =>
      useYjsCanvasCollab({
        roomId: 'interview:s1',
        isCollaborating: true,
        isHost: props.isHost ?? true,
        ...(props.guestToken ? { guestToken: props.guestToken } : {}),
        ...(p.locked !== undefined ? { locked: p.locked } : {}),
      }),
    { initialProps: { locked: props.locked } as { locked?: boolean } },
  );
}

describe('useYjsCanvasCollab document lifetime and recovery', () => {
  beforeEach(async () => {
    mocks.configs = [];
    mocks.providerDestroys = 0;
    mocks.socketConnects = 0;
    mocks.socketDestroys = 0;
    mocks.socketOpen = false;
    mocks.connectFails = false;
    mocks.sockets = [];
    let mints = 0;
    const mint = await mintMock();
    mint.mockReset();
    mint.mockImplementation(async () => {
      mints += 1;
      return { ok: true as const, status: 200, data: { token: `token-${mints}`, optional: false } };
    });
    vi.stubEnv('VITE_HOCUSPOCUS_URL', 'ws://localhost:1234');
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  it('reports synced only once the server copy has landed', async () => {
    const { result } = mount();
    await waitFor(() => expect(mocks.configs).toHaveLength(1));
    expect(result.current.doc).not.toBeNull();
    expect(result.current.synced).toBe(false);

    act(() => config(0).onSynced());
    expect(result.current.synced).toBe(true);
    expect(result.current.status).toBe('connected');
  });

  it('keeps the same document, still synced, across a dropped socket', async () => {
    const { result } = mount();
    await waitFor(() => expect(mocks.configs).toHaveLength(1));
    act(() => config(0).onSynced());
    const doc = result.current.doc;

    // The websocket itself went away; it reopens on its own.
    act(() => {
      config(0).onClose();
      config(0).onDisconnect();
    });
    expect(result.current.status).toBe('disconnected');
    expect(result.current.doc).toBe(doc);
    expect(result.current.synced).toBe(true);
    expect(mocks.configs).toHaveLength(1);
    expect(mocks.providerDestroys).toBe(0);

    act(() => config(0).onSynced());
    expect(result.current.status).toBe('connected');
    expect(result.current.doc).toBe(doc);
  });

  it('rebuilds the transport behind a new token when the server closes the document on an open socket', async () => {
    const mint = await mintMock();
    const { result } = mount();
    await waitFor(() => expect(mocks.configs).toHaveLength(1));
    act(() => config(0).onSynced());
    const doc = result.current.doc;
    mocks.socketOpen = true;

    act(() => config(0).onClose());
    expect(result.current.status).toBe('disconnected');

    await waitFor(() => expect(mocks.configs).toHaveLength(2));
    expect(mocks.providerDestroys).toBe(1);
    expect(mocks.socketDestroys).toBe(1);
    expect(mint).toHaveBeenCalledTimes(2);
    expect(await config(1).token()).toBe('token-2');
    // The same Y.Doc is handed to the new provider, so it merges.
    expect(config(1).document).toBe(config(0).document);
    expect(result.current.doc).toBe(doc);

    // The superseded provider can no longer move the status.
    act(() => config(0).onSynced());
    expect(result.current.status).toBe('connecting');
    act(() => config(1).onSynced());
    expect(result.current.status).toBe('connected');
  });

  it('rebuilds the transport when the server refuses the handshake', async () => {
    const { result } = mount();
    await waitFor(() => expect(mocks.configs).toHaveLength(1));
    mocks.socketOpen = true;

    act(() => config(0).onAuthenticationFailed({ reason: 'permission-denied' }));
    expect(result.current.status).toBe('disconnected');

    await waitFor(() => expect(mocks.configs).toHaveLength(2));
    expect(mocks.providerDestroys).toBe(1);
  });

  it('stops rebuilding a document the server keeps closing', async () => {
    vi.useFakeTimers();
    mount();
    await flushTimers(0);
    expect(mocks.configs).toHaveLength(1);
    mocks.socketOpen = true;

    for (let i = 0; i < 12; i += 1) {
      const latest = mocks.configs.length - 1;
      act(() => config(latest).onClose());
      await flushTimers(20_000);
    }
    // The first transport and eight rebuilds; then Retry is the way back.
    expect(mocks.configs).toHaveLength(9);
  });

  // An API deploy outlasting the relay's authz sweeps closes every room at
  // once; the bounded budget ran out in about a minute and every room stayed
  // offline until someone clicked Retry.
  it('keeps re-minting through an API outage and reconnects when it ends', async () => {
    vi.useFakeTimers();
    const mint = await mintMock();
    const { result } = mount();
    await flushTimers(0);
    act(() => config(0).onSynced());
    mocks.socketOpen = true;
    mint.mockResolvedValue({ ok: false, status: 503, error: 'unavailable' } as never);

    act(() => config(0).onClose());
    await flushTimers(10 * 60_000);

    expect(mint.mock.calls.length).toBeGreaterThan(20);
    expect(result.current.status).toBe('disconnected');

    mint.mockResolvedValue({
      ok: true,
      status: 200,
      data: { token: 'after-outage', optional: false },
    } as never);
    await flushTimers(20_000);
    expect(mocks.configs).toHaveLength(2);
    act(() => config(1).onSynced());
    expect(result.current.status).toBe('connected');
  });

  // A candidate joining during an API blip: the first mint 503s, nothing was
  // ever synced, and no retry was scheduled, so the board stayed detached
  // until someone noticed the banner and pressed Retry.
  it('retries a first mint that failed with a 5xx, a bounded number of times', async () => {
    vi.useFakeTimers();
    const mint = await mintMock();
    mint.mockResolvedValueOnce({ ok: false, status: 503, error: 'unavailable' } as never);
    const { result } = mount();
    await flushTimers(0);
    expect(mocks.configs).toHaveLength(0);
    expect(result.current.doc).toBeNull();

    await flushTimers(1_000);
    expect(mocks.configs).toHaveLength(1);
    expect(result.current.doc).not.toBeNull();

    // The budget is bounded while nothing ever synced.
    mint.mockReset();
    mint.mockResolvedValue({ ok: false, status: 503, error: 'unavailable' } as never);
    const before = mint.mock.calls.length;
    mount();
    await flushTimers(10 * 60_000);
    expect(mint.mock.calls.length - before).toBeLessThanOrEqual(9);
  });

  it('asks before leaving the page while edits made offline are unsent', async () => {
    const { result } = mount();
    await waitFor(() => expect(mocks.configs).toHaveLength(1));
    const leave = () => {
      const event = new Event('beforeunload', { cancelable: true });
      window.dispatchEvent(event);
      return event.defaultPrevented;
    };
    act(() => config(0).onSynced());
    result.current.doc!.getMap('panel').set('text', 'typed while live');
    expect(leave()).toBe(false);

    act(() => {
      config(0).onClose();
      config(0).onDisconnect();
    });
    result.current.doc!.getMap('panel').set('text', 'typed offline');
    expect(leave()).toBe(true);

    act(() => config(0).onSynced());
    expect(leave()).toBe(false);
  });

  it('waits out a board lock on the first mint and connects when the host unlocks', async () => {
    vi.useFakeTimers();
    const mint = await mintMock();
    mint.mockResolvedValueOnce(LOCKED as never).mockResolvedValueOnce(LOCKED as never);
    const { result, rerender } = mount({ isHost: false, guestToken: 'tok', locked: true });
    await flushTimers(0);

    expect(result.current.lockPending).toBe(true);
    expect(result.current.admissionPending).toBe(false);
    expect(result.current.status).toBe('disconnected');
    expect(result.current.doc).toBeNull();
    expect(mocks.configs).toHaveLength(0);

    // Still locked a second later; the next attempt backs off further.
    await flushTimers(1000);
    expect(mint).toHaveBeenCalledTimes(2);
    expect(result.current.lockPending).toBe(true);
    await flushTimers(1000);
    expect(mint).toHaveBeenCalledTimes(2);

    // The unlock arrives over the relay: ask again now, not at the next tick.
    rerender({ locked: false });
    await flushTimers(0);
    expect(mint).toHaveBeenCalledTimes(3);
    expect(mocks.configs).toHaveLength(1);
    expect(result.current.lockPending).toBe(false);
    expect(result.current.doc).not.toBeNull();
  });

  it('re-authenticates a guest whose document was closed by a lock, once unlocked', async () => {
    vi.useFakeTimers();
    const mint = await mintMock();
    const { result, rerender } = mount({ isHost: false, guestToken: 'tok', locked: false });
    await flushTimers(0);
    act(() => config(0).onSynced());
    const doc = result.current.doc;
    mocks.socketOpen = true;

    // Host locks: the relay closes the document, and the re-mint is refused.
    mint.mockResolvedValue(LOCKED as never);
    rerender({ locked: true });
    act(() => config(0).onClose());
    await flushTimers(0);
    expect(result.current.lockPending).toBe(true);
    expect(result.current.status).toBe('disconnected');
    // A document that has synced is kept, not detached.
    expect(result.current.doc).toBe(doc);
    expect(mocks.configs).toHaveLength(1);

    mint.mockImplementation(async () => ({
      ok: true as const,
      status: 200,
      data: { token: 'token-after-unlock', optional: false },
    }));
    rerender({ locked: false });
    await flushTimers(0);
    expect(mocks.configs).toHaveLength(2);
    expect(config(1).document).toBe(doc);
    expect(result.current.lockPending).toBe(false);
  });

  // The provider re-mints on every socket reopen. A refusal there used to be
  // handed to the server as '' — the handshake failed, `recover` rebuilt the
  // transport behind another refused mint, and each reopen spent one of the
  // eight bounded recoveries on a board that was simply locked.
  it('routes a refused re-mint from the token callback to the lock wait, not a recovery', async () => {
    vi.useFakeTimers();
    const mint = await mintMock();
    const { result } = mount({ isHost: false, guestToken: 'tok', locked: false });
    await flushTimers(0);
    act(() => config(0).onSynced());
    const doc = result.current.doc;
    expect(mocks.providerDestroys).toBe(0);

    // The socket dropped and reopened; the host locked the board meanwhile.
    mint.mockResolvedValue(LOCKED as never);
    expect(await config(0).token()).toBe('token-1');
    let token: string | undefined;
    await act(async () => {
      token = await config(0).token();
    });
    expect(token).toBe('');
    expect(result.current.lockPending).toBe(true);
    expect(result.current.status).toBe('disconnected');
    expect(result.current.doc).toBe(doc);
    // The transport went with the refusal, so the '' is never sent…
    expect(mocks.providerDestroys).toBe(1);
    // …and nothing rebuilds it at once: the lock poll owns the schedule.
    await flushTimers(0);
    expect(mocks.configs).toHaveLength(1);
    // A late failure from the dropped transport changes nothing either.
    act(() => config(0).onAuthenticationFailed({ reason: 'permission-denied' }));
    await flushTimers(0);
    expect(mocks.configs).toHaveLength(1);
    expect(mint).toHaveBeenCalledTimes(2);

    // The lock poll asks again on its own cadence.
    await flushTimers(1000);
    expect(mint).toHaveBeenCalledTimes(3);
  });

  it('gives up polling a lock that outlasts the bounded retries', async () => {
    vi.useFakeTimers();
    const mint = await mintMock();
    mint.mockResolvedValue(LOCKED as never);
    const { result } = mount({ isHost: false, guestToken: 'tok', locked: true });
    await flushTimers(2 * 60 * 60_000);
    // One mint on mount and 120 bounded retries.
    expect(mint).toHaveBeenCalledTimes(121);
    expect(result.current.lockPending).toBe(false);
  });

  it('Retry rebuilds the transport when the socket is open but the document is not syncing', async () => {
    const mint = await mintMock();
    const { result } = mount();
    await waitFor(() => expect(mocks.configs).toHaveLength(1));
    mocks.socketOpen = true;

    act(() => result.current.retry());
    await waitFor(() => expect(mocks.configs).toHaveLength(2));
    expect(mint).toHaveBeenCalledTimes(2);
    expect(mocks.socketDestroys).toBe(1);
  });

  it('Retry mints again after a refused mint left no transport', async () => {
    const mint = await mintMock();
    mint.mockResolvedValueOnce({ ok: false, status: 401, error: 'nope' } as never);
    const { result } = mount();
    await waitFor(() => expect(result.current.status).toBe('disconnected'));
    expect(mocks.configs).toHaveLength(0);

    act(() => result.current.retry());
    await waitFor(() => expect(mocks.configs).toHaveLength(1));
    expect(result.current.doc).not.toBeNull();
  });

  // The socket stops after a few attempts; an outage longer than that stayed
  // offline after the network came back, until a reload or a Retry click.
  it('reconnects when the network comes back, not when the socket is already open', async () => {
    const { result } = mount();
    await waitFor(() => expect(mocks.configs).toHaveLength(1));
    act(() => config(0).onSynced());
    act(() => {
      config(0).onClose();
      config(0).onDisconnect();
    });
    const before = mocks.socketConnects;
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    expect(mocks.socketConnects).toBe(before + 1);
    expect(result.current.status).toBe('connecting');

    mocks.socketOpen = true;
    act(() => {
      window.dispatchEvent(new Event('online'));
    });
    expect(mocks.socketConnects).toBe(before + 1);
    expect(mocks.configs).toHaveLength(1);
  });

  it('keeps one pending token request across retry events and cancels it when leaving', async () => {
    const mint = await mintMock();
    let signal: AbortSignal | undefined;
    mint.mockImplementationOnce((_room, _guest, requestSignal) => {
      signal = requestSignal;
      return new Promise((resolve) => {
        requestSignal?.addEventListener('abort', () => {
          resolve({ ok: false, status: 0, error: 'aborted', reason: 'aborted' });
        });
      });
    });
    const { result, unmount } = mount();
    await waitFor(() => expect(mint).toHaveBeenCalledTimes(1));

    await act(async () => {
      window.dispatchEvent(new Event('online'));
      result.current.retry();
      window.dispatchEvent(new Event('online'));
    });

    expect(mint).toHaveBeenCalledTimes(1);
    unmount();
    expect(signal?.aborted).toBe(true);
    expect(mocks.configs).toHaveLength(0);
  });

  it('keeps automatic online recovery stopped for an ended interview', async () => {
    const mint = await mintMock();
    mint.mockResolvedValueOnce({ ok: false, status: 404, error: 'interview ended' });
    const { result } = mount();
    await waitFor(() => expect(result.current.ended).toBe(true));

    await act(async () => window.dispatchEvent(new Event('online')));

    expect(mint).toHaveBeenCalledTimes(1);
    expect(result.current.ended).toBe(true);
  });

  // The socket restarts its own attempts after a drop and stops after a few:
  // the room read "reconnecting" for good while nothing was reconnecting.
  it('reads offline once the socket gives up, and starts again when the tab is shown', async () => {
    const { result } = mount();
    await waitFor(() => expect(mocks.configs).toHaveLength(1));
    act(() => config(0).onSynced());
    act(() => {
      config(0).onClose();
      config(0).onDisconnect();
    });
    expect(result.current.status).toBe('disconnected');

    // The socket's own restart runs out of attempts; its last close lands after.
    mocks.connectFails = true;
    await act(async () => {
      await mocks.sockets[0]!.connect();
    });
    expect(result.current.status).toBe('failed');
    act(() => config(0).onDisconnect());
    expect(result.current.status).toBe('failed');

    mocks.connectFails = false;
    const before = mocks.socketConnects;
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    expect(mocks.socketConnects).toBe(before + 1);
    expect(result.current.status).toBe('connecting');
    act(() => config(0).onSynced());
    expect(result.current.status).toBe('connected');
    expect(mocks.configs).toHaveLength(1);
  });

  it('does not report a start that a newer one replaced', async () => {
    const { result } = mount();
    await waitFor(() => expect(mocks.configs).toHaveLength(1));
    act(() => config(0).onSynced());
    act(() => config(0).onDisconnect());
    mocks.connectFails = true;
    const older = mocks.sockets[0]!.connect();
    mocks.connectFails = false;
    const newer = mocks.sockets[0]!.connect();
    await act(async () => {
      await Promise.all([older, newer]);
    });
    expect(result.current.status).toBe('disconnected');
  });

  it('backs off exponentially up to the cap', () => {
    expect(collabRetryDelayMs(0, 1000, 30_000)).toBe(1000);
    expect(collabRetryDelayMs(1, 1000, 30_000)).toBe(2000);
    expect(collabRetryDelayMs(4, 1000, 30_000)).toBe(16_000);
    expect(collabRetryDelayMs(5, 1000, 30_000)).toBe(30_000);
    expect(collabRetryDelayMs(500, 1000, 30_000)).toBe(30_000);
  });

  it('routes non-refusal reconnect token() failures through recovery instead of sending empty token, and wakes hidden retry()', async () => {
    const mint = await mintMock();
    mint.mockResolvedValueOnce({ ok: true, status: 200, data: { token: 'tok-1' } });
    const { result } = mount();
    await waitFor(() => expect(mocks.configs).toHaveLength(1));
    await expect(config(0).token()).resolves.toBe('tok-1');
    act(() => config(0).onSynced());
    expect(result.current.status).toBe('connected');

    // Transient 503 during provider reconnect token() callback:
    mint.mockResolvedValueOnce({ ok: false, status: 503, error: 'unavailable' });
    let reconnectTok = 'unset';
    await act(async () => {
      reconnectTok = await config(0).token();
    });
    expect(reconnectTok).toBe('');
    expect(mocks.providerDestroys).toBe(1);
    expect(result.current.status).toBe('disconnected');

    // Calling retry() while tab is hidden remembers to remint when visible again:
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'hidden' });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
      result.current.retry();
    });
    mint.mockResolvedValueOnce({ ok: true, status: 200, data: { token: 'tok-2' } });
    Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' });
    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'));
    });
    await waitFor(() => expect(mocks.configs).toHaveLength(2));
  });
});
