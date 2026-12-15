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

let state: StoredMockState = load();
let ephemeral = false;
const listeners = new Set<() => void>();
let listeningToStorage = false;
let revisionSequence = 0;
let persistenceDirty = false;
let pendingPhysicalRemoval = false;
/**
 * The raw record `state` is known to match; `undefined` forces the next read.
 * Every write carries a fresh revision, so an unchanged string has nothing to
 * adopt, and reconciling against it would re-run the parse and validation walk
 * on every store call.
 */
let reconciledRaw: string | null | undefined;

function readStoredRaw(): string | null {
  try {
    return window.localStorage.getItem(MOCK_ASSESSMENT_STORAGE_KEY);
  } catch {
    return null;
  }
}

export function nextRevision(): string {
  revisionSequence += 1;
  return `${Date.now().toString(36)}:${revisionSequence.toString(36)}:${Math.random()
    .toString(36)
    .slice(2)}`;
}

export function nextOpaqueToken(prefix: string): string {
  try {
    if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
      return `${prefix}:${crypto.randomUUID()}`;
    }
  } catch {
    // The revision generator still provides a per-tab random suffix.
  }
  return `${prefix}:${nextRevision()}`;
}

function notify(): void {
  for (const listener of listeners) listener();
}

function persistCurrentState(): boolean {
  if (ephemeral) return true;
  reconciledRaw = undefined;
  if (pendingPhysicalRemoval) {
    const removed = removeStored('local', MOCK_ASSESSMENT_STORAGE_KEY);
    if (!removed) return false;
    pendingPhysicalRemoval = false;
  }
  const envelope = persistedEnvelope(state);
  const persisted = envelope ? writeStored('local', MOCK_ASSESSMENT_STORAGE_KEY, envelope) : true;
  if (persisted) reconciledRaw = readStoredRaw();
  return persisted;
}

export function commitState(next: StoredMockState): void {
  state = next;
  persistenceDirty = !persistCurrentState();
  notify();
}

function reassertCurrentState(): void {
  if (!state.ownerUserId || (!state.value.session && !state.clearedSessionKey)) return;
  state = { ...state, revision: nextRevision() };
  persistenceDirty = !persistCurrentState();
}

function replaceFromStorage(next: StoredMockState): void {
  if (next.ownerUserId === state.ownerUserId && next.revision === state.revision) return;
  if (
    state.ownerUserId &&
    state.ownerUserId === next.ownerUserId &&
    state.value.session &&
    state.sessionKey
  ) {
    if (!next.value.session && next.clearedSessionKey === state.sessionKey) {
      state = next;
      notify();
      return;
    }
    if (next.value.session && next.sessionKey === state.sessionKey) {
      const merged = mergeSameSession(state.value, next.value);
      if (JSON.stringify(merged) !== JSON.stringify(next.value)) {
        commitState({ ...next, revision: nextRevision(), value: merged });
      } else {
        state = next;
        notify();
      }
      return;
    }
    if (!next.value.session && next.clearedSessionKey !== state.sessionKey) {
      reassertCurrentState();
      notify();
      return;
    }
    if (next.value.session && next.sessionKey !== state.sessionKey) {
      const localStartedAt = state.value.session.startedAt;
      const incomingStartedAt = next.value.session.startedAt;
      if (
        localStartedAt > incomingStartedAt ||
        (localStartedAt === incomingStartedAt && state.sessionKey > (next.sessionKey ?? ''))
      ) {
        reassertCurrentState();
        notify();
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
    reassertCurrentState();
    notify();
    return;
  }
  state = next;
  notify();
}

function adoptStoredState(): void {
  replaceFromStorage(load());
  reconciledRaw = persistenceDirty ? undefined : readStoredRaw();
}

export function reconcileFromStorage(): void {
  if (ephemeral) return;
  if (persistenceDirty) {
    if (!pendingPhysicalRemoval) {
      const stored = load();
      if (stored.ownerUserId || stored.value.session || stored.clearedSessionKey) {
        if (state.ownerUserId && stored.ownerUserId && state.ownerUserId !== stored.ownerUserId) {
          persistenceDirty = !persistCurrentState();
          return;
        }
        persistenceDirty = false;
        replaceFromStorage(stored);
        return;
      }
    }
    persistenceDirty = !persistCurrentState();
    return;
  }
  if (reconciledRaw !== undefined && readStoredRaw() === reconciledRaw) return;
  adoptStoredState();
}

function handleStorage(event: StorageEvent): void {
  if (ephemeral) return;
  if (event.key !== null && event.key !== MOCK_ASSESSMENT_STORAGE_KEY) return;
  if (pendingPhysicalRemoval) {
    persistenceDirty = !persistCurrentState();
    return;
  }
  persistenceDirty = false;
  adoptStoredState();
}

export function activateAudience(audience: MockAssessmentAudience | null): void {
  const identity = audience ? identityForAudience(audience) : null;
  if (!identity || identity.persist === !ephemeral) return;
  ephemeral = !identity.persist;
  state = ephemeral ? EMPTY_STORED_MOCK_STATE : load();
  reconciledRaw = ephemeral ? undefined : readStoredRaw();
  persistenceDirty = false;
  notify();
}

export function getRawMockState(): StoredMockState {
  return state;
}

export function isEphemeralAudience(): boolean {
  return ephemeral;
}

export function setOwnedState(audience: MockAssessmentAudience, next: MockStoreState): void {
  const identity = identityForAudience(audience);
  if (!identity || state.ownerUserId !== identity.userId || !state.sessionKey) return;
  commitState({
    ownerUserId: identity.userId,
    revision: nextRevision(),
    sessionKey: state.sessionKey,
    value: next,
    clearedSessionKey: null,
  });
}

export function ownedState(audience: MockAssessmentAudience | null): MockStoreState | null {
  if (!audience) return null;
  activateAudience(audience);
  reconcileFromStorage();
  const identity = identityForAudience(audience);
  return identity && state.ownerUserId === identity.userId ? state.value : null;
}

export function subscribeMockState(listener: () => void): () => void {
  listeners.add(listener);
  if (!listeningToStorage && typeof window !== 'undefined') {
    window.addEventListener('storage', handleStorage);
    listeningToStorage = true;
  }
  reconcileFromStorage();
  return () => {
    listeners.delete(listener);
    if (listeners.size === 0 && listeningToStorage && typeof window !== 'undefined') {
      window.removeEventListener('storage', handleStorage);
      listeningToStorage = false;
    }
  };
}

export function mockAssessmentSnapshot(audience: MockAssessmentAudience | null): MockStoreState {
  activateAudience(audience);
  reconcileFromStorage();
  const identity = audience ? identityForAudience(audience) : null;
  return identity && state.ownerUserId === identity.userId ? state.value : EMPTY_MOCK_STORE_STATE;
}

export function clearOwnedSession(audience: MockAssessmentAudience): void {
  const identity = identityForAudience(audience);
  if (
    !identity ||
    state.ownerUserId !== identity.userId ||
    !state.value.session ||
    !state.sessionKey
  ) {
    return;
  }
  commitState({
    ownerUserId: identity.userId,
    revision: nextRevision(),
    sessionKey: null,
    value: EMPTY_MOCK_STORE_STATE,
    clearedSessionKey: state.sessionKey,
  });
}

/** Account teardown has already established that every account-local key must go. */
export function clearMockAssessmentForAccountCleanup(): void {
  const hadSession =
    state.value.session !== null ||
    state.value.problems.length > 0 ||
    state.clearedSessionKey !== null;
  state = EMPTY_STORED_MOCK_STATE;
  ephemeral = false;
  pendingPhysicalRemoval = true;
  persistenceDirty = !persistCurrentState();
  if (hadSession) notify();
}

/** Test helper — drops persisted state between vitest cases. */
export function resetMockAssessmentForTests(): void {
  state = EMPTY_STORED_MOCK_STATE;
  ephemeral = false;
  reconciledRaw = undefined;
  persistenceDirty = false;
  pendingPhysicalRemoval = false;
  removeStored('local', MOCK_ASSESSMENT_STORAGE_KEY);
  if (listeningToStorage && typeof window !== 'undefined') {
    window.removeEventListener('storage', handleStorage);
    listeningToStorage = false;
  }
  listeners.clear();
}
