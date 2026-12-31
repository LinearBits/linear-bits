export interface AccountSession {
  readonly identity: string;
  readonly accountId: string | null;
  readonly identityEpoch: number;
  readonly departureCount: number;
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

export function registerAccountSessionReset(reset: Listener): () => void {
  return subscribe('reset', reset);
}

export function registerAccountSessionRefresh(refresh: Listener): () => void {
  return subscribe('refresh', refresh);
}

export function refreshAccountSession(): void {
  runPhase('refresh');
}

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
