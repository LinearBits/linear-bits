import { useSyncExternalStore } from 'react';
import {
  getBackendStatus,
  subscribeBackendStatus,
  type BackendStatus,
} from '@/lib/network/backendStatus';

/**
 * Subscribe to backend reachability. The same snapshot serves the server render,
 * so a prerendered page never claims an outage it has not observed.
 */
export function useBackendStatus(): BackendStatus {
  return useSyncExternalStore(subscribeBackendStatus, getBackendStatus, getBackendStatus);
}
