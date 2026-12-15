/**
 * The account this tab is acting for, held below React so module caches,
 * stores and the route tree can observe one identity instead of each feature
 * growing its own setter.
 *
 * `identityEpoch` advances, and `signal` aborts, whenever the identity changes.
 * `departureCount` advances only when a signed-in account this tab had adopted
 * leaves: sign-out, session loss, or another account or a guest replacing it.
 * A guest signing in and a re-read of the same account leave it alone, so
 * guest work carries into the account that signs in.
 */
export interface AccountSession {
  /** `anon`, `guest:<id>` or `user:<id>`: the transport's audience token. */
  readonly identity: string;
  /** The signed-in account, or null for a guest or a signed-out visitor. */
  readonly accountId: string | null;
  readonly identityEpoch: number;
  readonly departureCount: number;
  /** Aborted when this identity is replaced; the next session carries a fresh one. */
  readonly signal: AbortSignal;
}

interface AccountIdentity {
  id: string | null;
  anonymous: boolean;
}

type Listener = () => void;

function initialSession(): { controller: AbortController; session: AccountSession } {
  const controller = new AbortController();
  return {
    controller,
    session: {
      identity: 'anon',
      accountId: null,
      identityEpoch: 0,
      departureCount: 0,
      signal: controller.signal,
    },
  };
}

let { controller, session } = initialSession();
// `reset` subscribers are server-state caches that must be empty before any
// `listen` subscriber sees the next identity; `refresh` subscribers re-read
// them when the same identity's standing moves. Both register once at module
// load, so a test reset keeps them.
type Phase = 'reset' | 'refresh' | 'listen';
const subscribers = new Set<{ phase: Phase; run: Listener }>();

function subscribe(phase: Phase, run: Listener): () => void {
  const entry = { phase, run };
  subscribers.add(entry);
  return () => {
    subscribers.delete(entry);
  };
}

function runPhase(phase: Phase): void {
  for (const entry of [...subscribers]) {
    if (entry.phase !== phase) continue;
    try {
      entry.run();
    } catch (error) {
      // A subscriber must not stop auth from finishing the adoption it is in
      // the middle of; rethrow off-stack so the crash reporter still sees it.
      queueMicrotask(() => {
        throw error;
      });
    }
  }
}

export function currentAccountSession(): AccountSession {
  return session;
}

export function subscribeAccountSession(listener: Listener): () => void {
  return subscribe('listen', listener);
}

/**
 * Registers a cache that `publishAccountSession` empties whenever the identity
 * changes, before the old signal aborts and before any listener runs, so no
 * subscriber can read the departed account's server state. The query client
 * (`platform/api/query`) is the one cache registered here.
 */
export function registerAccountSessionReset(reset: Listener): () => void {
  return subscribe('reset', reset);
}

/**
 * Registers a cache that `refreshAccountSession` re-reads. The query client
 * registers here too, so auth can ask for a refresh without loading it.
 */
export function registerAccountSessionRefresh(refresh: Listener): () => void {
  return subscribe('refresh', refresh);
}

/**
 * The identity stays, but what backs it moved: a new cookie for the same
 * account, or a plan, subscription, role or grant change. Registered caches
 * refetch instead of emptying.
 */
export function refreshAccountSession(): void {
  runPhase('refresh');
}

/**
 * The only writer. AuthProvider calls it wherever it adopts an identity, after
 * the transport audience is set, so a subscriber that refetches is not aborted
 * by that audience change.
 */
export function publishAccountSession(next: AccountIdentity): void {
  const accountId = next.id && !next.anonymous ? next.id : null;
  const identity = !next.id ? 'anon' : next.anonymous ? `guest:${next.id}` : `user:${next.id}`;
  if (identity === session.identity) return;
  const departed = session.accountId !== null;
  const replaced = controller;
  controller = new AbortController();
  session = {
    identity,
    accountId,
    identityEpoch: session.identityEpoch + 1,
    departureCount: session.departureCount + (departed ? 1 : 0),
    signal: controller.signal,
  };
  runPhase('reset');
  replaced.abort();
  runPhase('listen');
}

export function resetAccountSessionForTests(): void {
  ({ controller, session } = initialSession());
  for (const entry of [...subscribers]) {
    if (entry.phase === 'listen') subscribers.delete(entry);
  }
  runPhase('reset');
}
