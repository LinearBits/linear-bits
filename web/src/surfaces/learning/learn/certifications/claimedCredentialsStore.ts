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
import { useEffect, useSyncExternalStore } from 'react';
import { listCredentials, type Credential } from '@linearbits/shared/api/credentialsApi';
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

let entry: ClaimedCredentials = IDLE;
let inflight: {
  userKey: string;
  token: object;
  promise: Promise<void>;
  /** Claims issued while this read was out; its list may predate them. */
  claimed: Record<string, Credential>;
} | null = null;
const listeners = new Set<() => void>();

function publish(next: ClaimedCredentials): void {
  entry = next;
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function snapshot(): ClaimedCredentials {
  return entry;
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
  userKey: string,
  opts: { force?: boolean } = {},
): Promise<void> {
  const fresh =
    entry.userKey === userKey &&
    entry.phase === 'ready' &&
    Date.now() - entry.fetchedAt < CLAIMED_FRESH_MS;
  if (fresh && !opts.force) return Promise.resolve();
  if (inflight?.userKey === userKey) return inflight.promise;

  publish({ ...IDLE, userKey });
  const token = {};
  // A read superseded by an account switch or a sign-out is dropped.
  const settle = (next: ClaimedCredentials): void => {
    if (inflight?.token !== token) return;
    const { claimed } = inflight;
    inflight = null;
    // A list read before a claim landed would drop that award, and the card
    // would offer Claim again for one the server already issued.
    if (next.phase !== 'ready') {
      publish(next);
      return;
    }
    const credentials = next.credentials.filter(
      (credential) => !Object.hasOwn(claimed, credential.id),
    );
    publish(withCredentials(next, [...credentials, ...Object.values(claimed)]));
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
  inflight = { userKey, token, promise, claimed: {} };
  return promise;
}

/** A claim the server just issued joins the entry without another read. */
export function recordClaimedCredential(userKey: string, credential: Credential): void {
  if (inflight?.userKey === userKey) inflight.claimed[credential.id] = credential;
  if (entry.userKey !== userKey) return;
  const credentials = entry.credentials.filter((current) => current.id !== credential.id);
  publish(withCredentials(entry, [...credentials, credential]));
}

/** `userKey` is null while signed out, which drops the previous account's awards. */
export function useClaimedCredentials(userKey: string | null): ClaimedCredentials {
  const current = useSyncExternalStore(subscribe, snapshot, snapshot);
  useEffect(() => {
    if (userKey !== null) {
      void loadClaimedCredentials(userKey);
      return;
    }
    inflight = null;
    if (entry !== IDLE) publish(IDLE);
  }, [userKey]);
  return userKey !== null && current.userKey === userKey ? current : IDLE;
}

registerAccountSessionReset(() => {
  inflight = null;
  if (entry !== IDLE) publish(IDLE);
});

export function resetClaimedCredentialsForTests(): void {
  entry = IDLE;
  inflight = null;
}
