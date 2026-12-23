import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import type { AuthApi } from '@/platform/session/authContext';
import { readStored, removeStored, writeStored } from '@/lib/persistence/studioStorage';
import {
  EMPTY_MOCK_STORE_STATE,
  EMPTY_STORED_MOCK_STATE,
  mergeSameSession,
  MOCK_ASSESSMENT_STORAGE_KEY,
  persistedEnvelope,
  validatePersistedMock,
  type MockStoreState,
  type PersistedMock,
  type StoredMockState,
} from './mockAssessmentPersistence';

declare const mockAssessmentAudienceBrand: unique symbol;
export type MockAssessmentAudience = string & {
  readonly [mockAssessmentAudienceBrand]: true;
};

const GUEST_ID = '__mock_assessment_guest__';

function audienceFromIdentity(
  userId: string,
  identityEpoch: number,
  persist: boolean,
): MockAssessmentAudience {
  return JSON.stringify([userId, identityEpoch, persist]) as MockAssessmentAudience;
}

export function mockAssessmentAudienceForAuth(
  auth: Pick<
    AuthApi,
    'configured' | 'loading' | 'authUnavailable' | 'userId' | 'identityEpoch' | 'isAnonymous'
  > | null,
  savePersonalization = true,
): MockAssessmentAudience | null {
  if (auth?.loading) return null;
  if (!auth?.configured || auth.authUnavailable || auth.isAnonymous || !auth.userId) {
    return audienceFromIdentity(GUEST_ID, 0, false);
  }
  if (!Number.isSafeInteger(auth.identityEpoch) || auth.identityEpoch < 0) {
    return null;
  }
  return audienceFromIdentity(auth.userId, auth.identityEpoch, savePersonalization);
}

export function identityForAudience(
  audience: MockAssessmentAudience,
): { userId: string; identityEpoch: number; persist: boolean } | null {
  try {
    const parsed = JSON.parse(audience) as unknown;
    if (!Array.isArray(parsed) || (parsed.length !== 2 && parsed.length !== 3)) return null;
    const [userId, identityEpoch, persist = true] = parsed;
    if (
      typeof userId !== 'string' ||
      !userId ||
      typeof identityEpoch !== 'number' ||
      !Number.isSafeInteger(identityEpoch) ||
      identityEpoch < 0 ||
      typeof persist !== 'boolean'
    ) {
      return null;
    }
    return { userId, identityEpoch, persist };
  } catch {
    return null;
  }
}

function load(): StoredMockState {
  const stored = readStored<PersistedMock | null>(
    'local',
    MOCK_ASSESSMENT_STORAGE_KEY,
    validatePersistedMock,
    () => null,
  );
  return stored
    ? {
        ownerUserId: stored.owner.userId,
        revision: stored.revision,
        sessionKey: stored.sessionKey,
        value: { session: stored.session, problems: stored.problems },
        clearedSessionKey: stored.clearedSessionKey,
      }
    : EMPTY_STORED_MOCK_STATE;
}

function readStoredRaw(): string | null {
  try {
    return window.localStorage.getItem(MOCK_ASSESSMENT_STORAGE_KEY);
  } catch {
    return null;
  }
}

interface MockAssessmentRecord {
  state: StoredMockState;
  ephemeral: boolean;
  readonly listeners: Set<() => void>;
  listeningToStorage: boolean;
  revisionSequence: number;
  persistenceDirty: boolean;
  pendingPhysicalRemoval: boolean;
  reconciledRaw: string | null | undefined;
  onStorage: (event: StorageEvent) => void;
}

const MOCK_ASSESSMENT_TOKEN = createRuntimeToken<MockAssessmentRecord>(
  'store/interview/mockAssessmentState',
);

function nextRevisionFor(rec?: MockAssessmentRecord): string {
  const seq = rec ? (rec.revisionSequence += 1) : 1;
  return `${Date.now().toString(36)}:${seq.toString(36)}:${Math.random().toString(36).slice(2)}`;
}

function notify(rec: MockAssessmentRecord): void {
  for (const listener of [...rec.listeners]) listener();
}

function persistCurrentState(rec: MockAssessmentRecord): boolean {
  if (rec.ephemeral) return true;
  rec.reconciledRaw = undefined;
  if (rec.pendingPhysicalRemoval) {
    const removed = removeStored('local', MOCK_ASSESSMENT_STORAGE_KEY);
    if (!removed) return false;
    rec.pendingPhysicalRemoval = false;
  }
  const envelope = persistedEnvelope(rec.state);
  const persisted = envelope ? writeStored('local', MOCK_ASSESSMENT_STORAGE_KEY, envelope) : true;
  if (persisted) rec.reconciledRaw = readStoredRaw();
  return persisted;
}

function commit(rec: MockAssessmentRecord, next: StoredMockState): void {
  rec.state = next;
  rec.persistenceDirty = !persistCurrentState(rec);
  notify(rec);
}

function reassertCurrentState(rec: MockAssessmentRecord): void {
  if (!rec.state.ownerUserId || (!rec.state.value.session && !rec.state.clearedSessionKey)) return;
  rec.state = { ...rec.state, revision: nextRevisionFor(rec) };
  rec.persistenceDirty = !persistCurrentState(rec);
}

function replaceFromStorage(rec: MockAssessmentRecord, next: StoredMockState): void {
  const state = rec.state;
  if (next.ownerUserId === state.ownerUserId && next.revision === state.revision) return;
  if (
    state.ownerUserId &&
    state.ownerUserId === next.ownerUserId &&
    state.value.session &&
    state.sessionKey
  ) {
    if (!next.value.session && next.clearedSessionKey === state.sessionKey) {
      rec.state = next;
      notify(rec);
      return;
    }
    if (next.value.session && next.sessionKey === state.sessionKey) {
      const merged = mergeSameSession(state.value, next.value);
      if (JSON.stringify(merged) !== JSON.stringify(next.value)) {
        commit(rec, { ...next, revision: nextRevisionFor(rec), value: merged });
      } else {
        rec.state = next;
        notify(rec);
      }
      return;
    }
    if (!next.value.session && next.clearedSessionKey !== state.sessionKey) {
      reassertCurrentState(rec);
      notify(rec);
      return;
    }
    if (next.value.session && next.sessionKey !== state.sessionKey) {
      const localStartedAt = state.value.session.startedAt;
      const incomingStartedAt = next.value.session.startedAt;
      if (
        localStartedAt > incomingStartedAt ||
        (localStartedAt === incomingStartedAt && state.sessionKey > (next.sessionKey ?? ''))
      ) {
        reassertCurrentState(rec);
        notify(rec);
        return;
      }
    }
  } else if (
    state.ownerUserId &&
    state.ownerUserId === next.ownerUserId &&
    state.clearedSessionKey &&
    next.value.session &&
    next.sessionKey === state.clearedSessionKey
  ) {
    reassertCurrentState(rec);
    notify(rec);
    return;
  }
  rec.state = next;
  notify(rec);
}

function adoptStoredState(rec: MockAssessmentRecord): void {
  replaceFromStorage(rec, load());
  rec.reconciledRaw = rec.persistenceDirty ? undefined : readStoredRaw();
}

function reconcile(rec: MockAssessmentRecord): void {
  if (rec.ephemeral) return;
  if (rec.persistenceDirty) {
    if (!rec.pendingPhysicalRemoval) {
      const stored = load();
      if (stored.ownerUserId || stored.value.session || stored.clearedSessionKey) {
        if (
          rec.state.ownerUserId &&
          stored.ownerUserId &&
          rec.state.ownerUserId !== stored.ownerUserId
        ) {
          rec.persistenceDirty = !persistCurrentState(rec);
          return;
        }
        rec.persistenceDirty = false;
        replaceFromStorage(rec, stored);
        return;
      }
    }
    rec.persistenceDirty = !persistCurrentState(rec);
    return;
  }
  if (rec.reconciledRaw !== undefined && readStoredRaw() === rec.reconciledRaw) return;
  adoptStoredState(rec);
}

function recordOf(runtime: AppRuntime): MockAssessmentRecord {
  return runtime.get(MOCK_ASSESSMENT_TOKEN, (rt) => {
    const rec: MockAssessmentRecord = {
      state: load(),
      ephemeral: false,
      listeners: new Set(),
      listeningToStorage: false,
      revisionSequence: 0,
      persistenceDirty: false,
      pendingPhysicalRemoval: false,
      reconciledRaw: undefined,
      onStorage(event: StorageEvent) {
        if (rec.ephemeral) return;
        if (event.key !== null && event.key !== MOCK_ASSESSMENT_STORAGE_KEY) return;
        if (rec.pendingPhysicalRemoval) {
          rec.persistenceDirty = !persistCurrentState(rec);
          return;
        }
        rec.persistenceDirty = false;
        adoptStoredState(rec);
      },
    };
    rt.onAccountReset(() => {
      rec.state = EMPTY_STORED_MOCK_STATE;
      rec.ephemeral = false;
      rec.reconciledRaw = undefined;
      rec.persistenceDirty = false;
      notify(rec);
    });
    return rec;
  });
}

export function nextRevision(runtime?: AppRuntime): string {
  return nextRevisionFor(runtime ? recordOf(runtime) : undefined);
}

export function nextOpaqueToken(prefix: string, runtime?: AppRuntime): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return `${prefix}:${crypto.randomUUID()}`;
    }
  } catch {
    // The revision generator still provides a per-tab random suffix.
  }
  return `${prefix}:${nextRevision(runtime)}`;
}

export function commitState(next: StoredMockState, runtime?: AppRuntime): void {
  if (!runtime) return;
  commit(recordOf(runtime), next);
}

export function reconcileFromStorage(runtime?: AppRuntime): void {
  if (!runtime) return;
  reconcile(recordOf(runtime));
}

export function activateAudience(
  audience: MockAssessmentAudience | null,
  runtime?: AppRuntime,
): void {
  if (!runtime) return;
  const rec = recordOf(runtime);
  const identity = audience ? identityForAudience(audience) : null;
  if (!identity || identity.persist === !rec.ephemeral) return;
  rec.ephemeral = !identity.persist;
  rec.state = rec.ephemeral ? EMPTY_STORED_MOCK_STATE : load();
  rec.reconciledRaw = rec.ephemeral ? undefined : readStoredRaw();
  rec.persistenceDirty = false;
  notify(rec);
}

export function getRawMockState(runtime?: AppRuntime): StoredMockState {
  return runtime ? recordOf(runtime).state : EMPTY_STORED_MOCK_STATE;
}

export function isEphemeralAudience(runtime?: AppRuntime): boolean {
  return runtime ? recordOf(runtime).ephemeral : false;
}

export function setOwnedState(
  audience: MockAssessmentAudience,
  next: MockStoreState,
  runtime?: AppRuntime,
): void {
  if (!runtime) return;
  const rec = recordOf(runtime);
  const identity = identityForAudience(audience);
  if (!identity || rec.state.ownerUserId !== identity.userId || !rec.state.sessionKey) return;
  commit(rec, {
    ownerUserId: identity.userId,
    revision: nextRevisionFor(rec),
    sessionKey: rec.state.sessionKey,
    value: next,
    clearedSessionKey: null,
  });
}

export function ownedState(
  audience: MockAssessmentAudience | null,
  runtime?: AppRuntime,
): MockStoreState | null {
  if (!audience || !runtime) return null;
  const rec = recordOf(runtime);
  activateAudience(audience, runtime);
  reconcile(rec);
  const identity = identityForAudience(audience);
  return identity && rec.state.ownerUserId === identity.userId ? rec.state.value : null;
}

export function subscribeMockState(listener: () => void, runtime?: AppRuntime): () => void {
  if (!runtime) return () => {};
  const rec = recordOf(runtime);
  rec.listeners.add(listener);
  if (!rec.listeningToStorage && typeof window !== 'undefined') {
    window.addEventListener('storage', rec.onStorage);
    rec.listeningToStorage = true;
  }
  reconcile(rec);
  return () => {
    rec.listeners.delete(listener);
    if (rec.listeners.size === 0 && rec.listeningToStorage && typeof window !== 'undefined') {
      window.removeEventListener('storage', rec.onStorage);
      rec.listeningToStorage = false;
    }
  };
}

export function mockAssessmentSnapshot(
  audience: MockAssessmentAudience | null,
  runtime?: AppRuntime,
): MockStoreState {
  if (!runtime) return EMPTY_MOCK_STORE_STATE;
  const rec = recordOf(runtime);
  activateAudience(audience, runtime);
  reconcile(rec);
  const identity = audience ? identityForAudience(audience) : null;
  return identity && rec.state.ownerUserId === identity.userId
    ? rec.state.value
    : EMPTY_MOCK_STORE_STATE;
}

export function clearOwnedSession(audience: MockAssessmentAudience, runtime?: AppRuntime): void {
  if (!runtime) return;
  const rec = recordOf(runtime);
  const identity = identityForAudience(audience);
  if (
    !identity ||
    rec.state.ownerUserId !== identity.userId ||
    !rec.state.value.session ||
    !rec.state.sessionKey
  ) {
    return;
  }
  commit(rec, {
    ownerUserId: identity.userId,
    revision: nextRevisionFor(rec),
    sessionKey: null,
    value: EMPTY_MOCK_STORE_STATE,
    clearedSessionKey: rec.state.sessionKey,
  });
}

export function clearMockAssessmentForAccountCleanup(runtime?: AppRuntime): void {
  if (!runtime) {
    removeStored('local', MOCK_ASSESSMENT_STORAGE_KEY);
    return;
  }
  const rec = recordOf(runtime);
  const hadSession =
    rec.state.value.session !== null ||
    rec.state.value.problems.length > 0 ||
    rec.state.clearedSessionKey !== null;
  rec.state = EMPTY_STORED_MOCK_STATE;
  rec.ephemeral = false;
  rec.pendingPhysicalRemoval = true;
  rec.persistenceDirty = !persistCurrentState(rec);
  if (hadSession) notify(rec);
}

export function resetMockAssessmentForTests(runtime?: AppRuntime): void {
  removeStored('local', MOCK_ASSESSMENT_STORAGE_KEY);
  if (!runtime) return;
  const rec = recordOf(runtime);
  rec.state = EMPTY_STORED_MOCK_STATE;
  rec.ephemeral = false;
  rec.reconciledRaw = undefined;
  rec.persistenceDirty = false;
  rec.pendingPhysicalRemoval = false;
  if (rec.listeningToStorage && typeof window !== 'undefined') {
    window.removeEventListener('storage', rec.onStorage);
    rec.listeningToStorage = false;
  }
  rec.listeners.clear();
}
