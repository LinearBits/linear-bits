import { useQuery } from '@tanstack/react-query';
import { apiUrl, parseJsonText, requestAbortScope } from '@linearbits/shared/api/request';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';

export type ErpRuntimeOfflineReason = 'disabled' | 'not-mounted';

type ErpRuntimeState =
  | { readonly state: 'checking' }
  | { readonly state: 'running' }
  | { readonly state: 'offline'; readonly reason: ErpRuntimeOfflineReason };

interface StatusBody {
  readonly enabled?: unknown;
  readonly mounted?: unknown;
}

/** Answers that mean "no ERP here": no bridge route or a gated runtime. */
function isOfflineStatus(status: number): boolean {
  return status === 404 || status === 503;
}

async function readStatus(
  signal: AbortSignal | undefined,
): Promise<{ readonly status: number; readonly body: StatusBody | null }> {
  const scope = requestAbortScope(signal);
  try {
    const res = await fetch(apiUrl('/api/erp/status'), {
      headers: { Accept: 'application/json' },
      credentials: 'include',
      signal: scope.signal,
    });
    if (!res.ok) return { status: res.status, body: null };
    const body = parseJsonText<StatusBody>(await res.text());
    return { status: res.status, body: body && typeof body === 'object' ? body : null };
  } finally {
    scope.cleanup();
  }
}

/**
 * Whether the embedded ERP runtime can serve this console, from
 * `GET /api/erp/status` (open even while the `erp` flag is off). No server at
 * all reads as offline too. Any other failure is inconclusive and reads as
 * running, so the console still renders and shows its own per-tab errors
 * instead of a misleading offline notice.
 */
export async function fetchErpRuntimeState(signal?: AbortSignal): Promise<ErpRuntimeState> {
  let answer: Awaited<ReturnType<typeof readStatus>>;
  try {
    answer = await readStatus(signal);
  } catch (err) {
    if (signal?.aborted) throw err;
    return { state: 'offline', reason: 'not-mounted' };
  }
  if (isOfflineStatus(answer.status)) return { state: 'offline', reason: 'not-mounted' };
  if (answer.body?.mounted === false) return { state: 'offline', reason: 'not-mounted' };
  if (answer.body?.enabled === false) return { state: 'offline', reason: 'disabled' };
  return { state: 'running' };
}

export function useErpRuntimeState(): ErpRuntimeState {
  const runtime = useAppRuntime();
  const query = useQuery(
    {
      queryKey: ['erp-runtime-state'],
      queryFn: ({ signal }) => fetchErpRuntimeState(signal),
      staleTime: 0,
    },
    runtime.queryClient,
  );
  return query.data ?? { state: 'checking' };
}
