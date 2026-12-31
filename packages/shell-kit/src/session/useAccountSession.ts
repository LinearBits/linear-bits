import { useSyncExternalStore } from 'react';
import {
  currentAccountSession,
  subscribeAccountSession,
  type AccountSession,
} from './accountSession';

export function useAccountSession(): AccountSession {
  return useSyncExternalStore(
    subscribeAccountSession,
    currentAccountSession,
    currentAccountSession,
  );
}

export function useAccountIdentity(): string {
  return useAccountSession().identity;
}
