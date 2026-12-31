import { QueryClient, skipToken, useQuery, type UseQueryResult } from '@tanstack/react-query';
import {
  currentAccountSession,
  registerAccountSessionRefresh,
  registerAccountSessionReset,
} from '../session/accountSession';
import { useAccountIdentity } from '../session/useAccountSession';
import { DEFAULT_QUERY_STALE_TIME_MS } from '../runtime/createAppRuntime';

export function createPlatformQueryClient(): QueryClient {
  const client = new QueryClient({
    defaultOptions: {
      queries: {
        staleTime: DEFAULT_QUERY_STALE_TIME_MS,
        gcTime: 5 * 60_000,
        retry: false,
        refetchOnWindowFocus: false,
      },
      mutations: { retry: false, networkMode: 'always' },
    },
  });
  registerAccountSessionReset(() => {
    void client.cancelQueries();
    client.clear();
  });
  registerAccountSessionRefresh(() => {
    void client.invalidateQueries();
  });
  return client;
}

export type AccountKeyParts = readonly [domain: string, resource: string, ...args: unknown[]];
type AccountQueryKey = readonly [identity: string, ...AccountKeyParts];

export interface AccountQuery<T> {
  readonly key: AccountKeyParts;
  readonly read: (signal: AbortSignal) => Promise<T>;
  readonly staleTime?: number;
}

export function accountQuery<T>(
  key: AccountKeyParts,
  read: (signal: AbortSignal) => Promise<T>,
  options: { staleTime?: number } = {},
): AccountQuery<T> {
  return { key, read, ...options };
}

export function useAccountQuery<T>(
  client: QueryClient,
  query: AccountQuery<T> | null,
  options: { enabled?: boolean; refetchInterval?: number | false } = {},
): UseQueryResult<T, Error> {
  const identity = useAccountIdentity();
  const read = query && options.enabled !== false ? query.read : null;
  return useQuery<T, Error, T, AccountQueryKey>(
    {
      queryKey: [identity, ...(query?.key ?? ['none', 'none'])],
      queryFn: read ? ({ signal }) => read(signal) : skipToken,
      ...(query?.staleTime !== undefined ? { staleTime: query.staleTime } : {}),
      ...(options.refetchInterval !== undefined
        ? { refetchInterval: options.refetchInterval }
        : {}),
    },
    client,
  );
}

export function currentAccountQueryKey(parts: AccountKeyParts): AccountQueryKey {
  return [currentAccountSession().identity, ...parts];
}
