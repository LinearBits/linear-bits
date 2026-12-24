import type { QueryClient } from '@tanstack/react-query';
import type { ComponentType, ReactNode } from 'react';
import { createRuntimeToken, type AppRuntime, type RuntimeToken } from './appRuntimeTypes';

/** How long a read stays fresh before a remount or a focus refetches it. */
export const DEFAULT_QUERY_STALE_TIME_MS = 30_000;
export const DEFAULT_QUERY_GC_TIME_MS = 5 * 60_000;

export type QueryClientProviderComponent = ComponentType<{
  client: QueryClient;
  children: ReactNode;
}>;

export interface QueryRuntimeRegistration {
  createClient: (gcTime?: number) => QueryClient;
  Provider: QueryClientProviderComponent;
}

export interface CreateAppRuntimeOptions {
  queryClient?: QueryClient;
  /** Default query gcTime used when a client factory is registered. */
  defaultGcTimeMs?: number;
}

interface QuerySlot {
  client: QueryClient | null;
  defaultGcTimeMs: number;
  listeners: Set<() => void>;
}

const QUERY_SLOT_TOKEN = createRuntimeToken<QuerySlot>('lib/runtime/querySlot');

const queryRuntime: {
  createClient: ((gcTime?: number) => QueryClient) | null;
  Provider: QueryClientProviderComponent | null;
} = {
  createClient: null,
  Provider: null,
};

/**
 * Registers the concrete TanStack Query constructor and provider once the
 * query library has loaded (or synchronously in Vitest setup).
 */
export function registerQueryRuntime(registration: QueryRuntimeRegistration): void {
  queryRuntime.createClient = registration.createClient;
  queryRuntime.Provider = registration.Provider;
}

export function getQueryClientProvider(): QueryClientProviderComponent | null {
  return queryRuntime.Provider;
}

function querySlotOf(runtime: AppRuntime): QuerySlot {
  return runtime.get(QUERY_SLOT_TOKEN, () => ({
    client: null,
    defaultGcTimeMs: DEFAULT_QUERY_GC_TIME_MS,
    listeners: new Set(),
  }));
}

function notifyQueryListeners(slot: QuerySlot): void {
  for (const listener of [...slot.listeners]) {
    listener();
  }
}

export function attachRuntimeQueryClient(runtime: AppRuntime, client: QueryClient): QueryClient {
  const slot = querySlotOf(runtime);
  if (slot.client === client) return client;
  slot.client = client;
  notifyQueryListeners(slot);
  return client;
}

export function getOrCreateRuntimeQueryClient(runtime: AppRuntime): QueryClient | null {
  const slot = querySlotOf(runtime);
  if (slot.client) return slot.client;
  if (!queryRuntime.createClient) return null;
  const created = queryRuntime.createClient(slot.defaultGcTimeMs);
  slot.client = created;
  return created;
}

export function isQueryRuntimeReady(runtime: AppRuntime): boolean {
  return getOrCreateRuntimeQueryClient(runtime) !== null && queryRuntime.Provider !== null;
}

export function subscribeRuntimeQueryClient(runtime: AppRuntime, listener: () => void): () => void {
  const slot = querySlotOf(runtime);
  slot.listeners.add(listener);
  return () => {
    slot.listeners.delete(listener);
  };
}

export function createAppRuntime(options: CreateAppRuntimeOptions = {}): AppRuntime {
  const services = new Map<symbol, unknown>();
  const resetListeners = new Set<() => void>();
  const refreshListeners = new Set<() => void>();
  const slot: QuerySlot = {
    client: options.queryClient ?? null,
    defaultGcTimeMs: options.defaultGcTimeMs ?? DEFAULT_QUERY_GC_TIME_MS,
    listeners: new Set(),
  };
  services.set(QUERY_SLOT_TOKEN.id, slot);

  const runtime: AppRuntime = {
    get queryClient(): QueryClient {
      const client = getOrCreateRuntimeQueryClient(runtime);
      if (!client) {
        throw new Error(
          'QueryClient has not finished loading; wrap query-backed routes in QueryRuntimeGate.',
        );
      }
      return client;
    },

    get<T>(token: RuntimeToken<T>, factory: (rt: AppRuntime) => T): T {
      if (services.has(token.id)) {
        return services.get(token.id) as T;
      }
      const instance = factory(runtime);
      services.set(token.id, instance);
      return instance;
    },

    onAccountReset(listener: () => void): () => void {
      resetListeners.add(listener);
      return () => {
        resetListeners.delete(listener);
      };
    },

    resetAccountState(): void {
      if (slot.client) {
        void slot.client.cancelQueries();
        slot.client.clear();
      }
      for (const listener of [...resetListeners]) {
        listener();
      }
    },

    onAccountRefresh(listener: () => void): () => void {
      refreshListeners.add(listener);
      return () => {
        refreshListeners.delete(listener);
      };
    },

    refreshAccountState(): void {
      if (slot.client) {
        void slot.client.invalidateQueries();
      }
      for (const listener of [...refreshListeners]) {
        listener();
      }
    },

    dispose(): void {
      if (slot.client) {
        void slot.client.cancelQueries();
        slot.client.clear();
      }
      services.clear();
      resetListeners.clear();
      refreshListeners.clear();
      slot.listeners.clear();
    },
  };

  return runtime;
}

/** Creates an isolated runtime for unit tests with immediate query garbage collection. */
export function createTestRuntime(options: CreateAppRuntimeOptions = {}): AppRuntime {
  return createAppRuntime({
    ...options,
    defaultGcTimeMs: options.defaultGcTimeMs ?? 0,
  });
}
