import { useSyncExternalStore } from 'react';
import {
  currentAccountSession,
  subscribeAccountSession,
  type AccountSession,
} from '@/lib/session/accountSession';

export function useAccountSession(): AccountSession {
  return useSyncExternalStore(
    subscribeAccountSession,
    currentAccountSession,
    currentAccountSession,
  );
}

function currentIdentity(): string {
  return currentAccountSession().identity;
}

/** `anon`, `guest:<id>` or `user:<id>`; re-renders only when the identity changes. */
export function useAccountIdentity(): string {
  return useSyncExternalStore(subscribeAccountSession, currentIdentity, currentIdentity);
}

function currentIdentityEpoch(): number {
  return currentAccountSession().identityEpoch;
}

/** The account session's generation; advances whenever the identity changes. */
export function useIdentityEpoch(): number {
  return useSyncExternalStore(subscribeAccountSession, currentIdentityEpoch, currentIdentityEpoch);
}
