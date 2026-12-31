import { safeLocalStorage } from '@linearbits/shared/safeStorage';

export const SIGNED_IN_HINT_KEY = 'linear-pad:signed-in-hint';
export const SIGNED_IN_OWNER_KEY = 'linear-pad:signed-in-owner';
export const SIGNED_IN_HINT_AUDIENCE = 'signed-in-hint';
const SIGNED_IN_HINT_CLEARED_EVENT = 'linear-pad:signed-in-hint-cleared';

export function subscribeSignedInHintCleared(listener: () => void): () => void {
  if (typeof window === 'undefined') return () => {};
  const handler = () => listener();
  window.addEventListener(SIGNED_IN_HINT_CLEARED_EVENT, handler);
  return () => window.removeEventListener(SIGNED_IN_HINT_CLEARED_EVENT, handler);
}

export function readSignedInHint(): boolean {
  try {
    return safeLocalStorage()?.getItem(SIGNED_IN_HINT_KEY) === '1';
  } catch {
    return false;
  }
}

export function readSignedInOwner(): string | null {
  try {
    return safeLocalStorage()?.getItem(SIGNED_IN_OWNER_KEY) ?? null;
  } catch {
    return null;
  }
}

export function canSpeculateSignedInSession(auth: {
  loading: boolean;
  authUnavailable?: boolean;
}): boolean {
  return auth.loading === true && auth.authUnavailable !== true && readSignedInHint();
}

export function writeSignedInHint(signedIn: boolean, ownerId?: string): void {
  const storage = safeLocalStorage();
  try {
    if (signedIn) {
      if (ownerId) storage?.setItem(SIGNED_IN_OWNER_KEY, ownerId);
      storage?.setItem(SIGNED_IN_HINT_KEY, '1');
    } else {
      storage?.removeItem(SIGNED_IN_HINT_KEY);
      storage?.removeItem(SIGNED_IN_OWNER_KEY);
      if (typeof window !== 'undefined' && typeof Event === 'function') {
        window.dispatchEvent(new Event(SIGNED_IN_HINT_CLEARED_EVENT));
      }
    }
  } catch {
    // Ignore restricted storage environments.
  }
}
