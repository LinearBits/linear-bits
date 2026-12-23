/**
 * The signed-in learner's claimed certification awards, shared by My Learning's
 * vault and the certification tracks page.
 *
 * Both surfaces used to read `/api/credentials` on every mount, so each hop
 * between them re-fetched a list that almost never changes. One entry per
 * account lives here instead: concurrent readers share a request, a fresh entry
 * is served without one, and a component that unmounts mid-read simply stops
 * listening — the answer still lands in the cache for the next reader.
 */
import { useCallback, useEffect, useSyncExternalStore } from 'react';
import { listCredentials, type Credential } from '@linearbits/shared/api/credentialsApi';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { registerAccountSessionReset } from '@/lib/session/accountSession';
import { indexCertificationCredentials } from './certificationCatalog';

interface ClaimedCredentials {
  /** Account the entry was read for; `null` before any signed-in read. */
  readonly userKey: string | null;
  readonly phase: 'loading' | 'ready' | 'error';
  readonly byId: Record<string, Credential>;
  readonly credentials: readonly Credential[];
  readonly fetchedAt: number;
}

const CLAIMED_FRESH_MS = 60_000;

const EMPTY_BY_ID: Record<string, Credential> = Object.freeze({});
const IDLE: ClaimedCredentials = Object.freeze({
  userKey: null,
  phase: 'loading',
  byId: EMPTY_BY_ID,
  credentials: [],
  fetchedAt: 0,
});

interface ClaimedCredentialsState {
  entry: ClaimedCredentials;
  inflight: {
    userKey: string;
    token: object;
    promise: Promise<void>;
    /** Claims issued while this read was out; its list may predate them. */
    claimed: Record<string, Credential>;
  } | null;
  listeners: Set<() => void>;
}

const CLAIMED_CREDENTIALS_TOKEN = createRuntimeToken<ClaimedCredentialsState>(
  'learning/claimed-credentials',
);

function publish(state: ClaimedCredentialsState, next: ClaimedCredentials): void {
  state.entry = next;
  for (const listener of state.listeners) listener();
}

function stateOf(runtime: AppRuntime): ClaimedCredentialsState {
  return runtime.get(CLAIMED_CREDENTIALS_TOKEN, (rt) => {
    const state: ClaimedCredentialsState = {
      entry: IDLE,
      inflight: null,
      listeners: new Set<() => void>(),
    };
    const reset = () => {
      state.inflight = null;
      if (state.entry !== IDLE) publish(state, IDLE);
    };
    registerAccountSessionReset(reset);
    rt.onAccountReset(reset);
    return state;
  });
}

function failed(userKey: string): ClaimedCredentials {
  return { ...IDLE, userKey, phase: 'error' };
}

function withCredentials(
  next: ClaimedCredentials,
  credentials: readonly Credential[],
): ClaimedCredentials {
  return { ...next, credentials, byId: indexCertificationCredentials(credentials) };
}

/**
 * Read the account's claimed awards unless a fresh read is already here. Anything
 * older reloads from a loading state, never shown as known: Claim offered on a stale
 * list re-prompts for an award another device may have claimed, which the server
 * answers with a misleading 409. `force` is the Retry control.
 */
export function loadClaimedCredentials(
  runtime: AppRuntime,
  userKey: string,
  opts: { force?: boolean } = {},
): Promise<void> {
  const state = stateOf(runtime);
  const fresh =
    state.entry.userKey === userKey &&
    state.entry.phase === 'ready' &&
    Date.now() - state.entry.fetchedAt < CLAIMED_FRESH_MS;
  if (fresh && !opts.force) return Promise.resolve();
  if (state.inflight?.userKey === userKey) return state.inflight.promise;

  publish(state, { ...IDLE, userKey });
  const token = {};
  // A read superseded by an account switch or a sign-out is dropped.
  const settle = (next: ClaimedCredentials): void => {
    if (state.inflight?.token !== token) return;
    const { claimed } = state.inflight;
    state.inflight = null;
    // A list read before a claim landed would drop that award, and the card
    // would offer Claim again for one the server already issued.
    if (next.phase !== 'ready') {
      publish(state, next);
      return;
    }
    const credentials = next.credentials.filter(
      (credential) => !Object.hasOwn(claimed, credential.id),
    );
    publish(state, withCredentials(next, [...credentials, ...Object.values(claimed)]));
  };
  const promise = listCredentials().then(
    (res) =>
      settle(
        res.ok
          ? {
              userKey,
              phase: 'ready',
              byId: EMPTY_BY_ID,
              credentials: res.data,
              fetchedAt: Date.now(),
            }
          : failed(userKey),
      ),
    () => settle(failed(userKey)),
  );
  state.inflight = { userKey, token, promise, claimed: {} };
  return promise;
}

/** A claim the server just issued joins the entry without another read. */
export function recordClaimedCredential(
  runtime: AppRuntime,
  userKey: string,
  credential: Credential,
): void {
  const state = stateOf(runtime);
  if (state.inflight?.userKey === userKey) state.inflight.claimed[credential.id] = credential;
  if (state.entry.userKey !== userKey) return;
  const credentials = state.entry.credentials.filter((current) => current.id !== credential.id);
  publish(state, withCredentials(state.entry, [...credentials, credential]));
}

/** `userKey` is null while signed out, which drops the previous account's awards. */
export function useClaimedCredentials(userKey: string | null): ClaimedCredentials {
  const runtime = useAppRuntime();
  const state = stateOf(runtime);
  const subscribe = useCallback(
    (listener: () => void): (() => void) => {
      state.listeners.add(listener);
      return () => {
        state.listeners.delete(listener);
      };
    },
    [state],
  );
  const snapshot = useCallback(() => state.entry, [state]);
  const current = useSyncExternalStore(subscribe, snapshot, snapshot);
  useEffect(() => {
    if (userKey !== null) {
      void loadClaimedCredentials(runtime, userKey);
      return;
    }
    state.inflight = null;
    if (state.entry !== IDLE) publish(state, IDLE);
  }, [runtime, state, userKey]);
  return userKey !== null && current.userKey === userKey ? current : IDLE;
}

export function resetClaimedCredentialsForTests(runtime: AppRuntime = currentAppRuntime()): void {
  const state = stateOf(runtime);
  state.entry = IDLE;
  state.inflight = null;
}
