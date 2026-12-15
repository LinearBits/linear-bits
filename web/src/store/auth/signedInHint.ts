import { readStorageText, removeStorageValue, writeStorageText } from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';

/**
 * Cache/audience key for cookie-backed reads started before `/api/auth/me`.
 * The session cookie is the real credential; this string is only a placeholder
 * until AuthProvider publishes the profile id.
 */
export const SIGNED_IN_HINT_AUDIENCE = 'signed-in-hint';
const clearedListeners = new Set<() => void>();

export function subscribeSignedInHintCleared(listener: () => void): () => void {
  clearedListeners.add(listener);
  return () => clearedListeners.delete(listener);
}

export function readSignedInHint(): boolean {
  return readStorageText(STORAGE_KEYS.AUTH_SIGNED_IN_HINT) === '1';
}

export function readSignedInOwner(): string | null {
  return readStorageText(STORAGE_KEYS.AUTH_SIGNED_IN_OWNER);
}

/** Start account GETs while `/api/auth/me` is in flight — never after an outage. */
export function canSpeculateSignedInSession(auth: {
  loading: boolean;
  authUnavailable?: boolean;
}): boolean {
  return auth.loading === true && auth.authUnavailable !== true && readSignedInHint();
}

export function writeSignedInHint(signedIn: boolean, ownerId?: string): void {
  if (signedIn) {
    if (ownerId) writeStorageText(STORAGE_KEYS.AUTH_SIGNED_IN_OWNER, ownerId);
    writeStorageText(STORAGE_KEYS.AUTH_SIGNED_IN_HINT, '1');
  } else {
    removeStorageValue(STORAGE_KEYS.AUTH_SIGNED_IN_HINT);
    removeStorageValue(STORAGE_KEYS.AUTH_SIGNED_IN_OWNER);
    for (const listener of clearedListeners) listener();
  }
}
