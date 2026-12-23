import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { accountQuery, useAccountQuery } from '@/platform/api/query/accountQuery';
import { hasStaffEntitlements } from '@linearbits/shared/permissions';
import { effectivePlanId } from '@/platform/api/billingApi';
import {
  fetchMlInsight,
  fetchMlTool,
  type MlInsightModule,
  type MlOutcome,
  type MlPayload,
  type MlResult,
  type MlRouteKind,
  type MlToolModule,
} from '@/platform/api/mlApi';
import { useAuthOptional } from '@/platform/session/authContext';

/**
 * `idle` — nothing was asked: a guest, an unresolved session or plan, or no
 * payload yet. `unavailable` — the gateway (or the plan) said no. Surfaces
 * render only on `ready`, so both of those leave the page untouched.
 */
type MlStatus = 'idle' | 'loading' | 'ready' | 'unavailable';

interface MlState<T> {
  status: MlStatus;
  data: T | null;
  reason: string | null;
}

type MlGate = 'open' | 'wait' | 'closed' | 'plan';

const IDLE = { status: 'idle', data: null, reason: null } as const;
const LOADING = { status: 'loading', data: null, reason: null } as const;
const PLAN_LOCKED = { status: 'unavailable', data: null, reason: 'plan' } as const;

/**
 * Whether this viewer may ask the gateway at all. Both routes need a signed-in
 * account and a settled plan. Tools spend the account's pad-ML meter, and
 * hosted model insights require Pro independently of basic saved learning.
 */
export function useMlGate(kind: MlRouteKind): { gate: MlGate; owner: string | null } {
  const auth = useAuthOptional();
  const entitlements = useOptionalEntitlements();
  const owner =
    auth && auth.loading !== true && auth.isAnonymous === false && auth.userId
      ? `${auth.userId}\u0001${auth.identityEpoch ?? 0}`
      : null;
  if (!owner) return { gate: auth?.loading ? 'wait' : 'closed', owner };
  if (!entitlements || typeof entitlements.can !== 'function') return { gate: 'closed', owner };
  if (entitlements.loading) return { gate: 'wait', owner };
  if (kind === 'tools') return { gate: 'open', owner };
  const profile = auth?.profile;
  const plan =
    entitlements.me?.effective_plan_id ??
    effectivePlanId(profile?.plan_id, profile?.subscription_status, profile?.current_period_end);
  return { gate: plan === 'pro' || hasStaffEntitlements(profile) ? 'open' : 'plan', owner };
}

function serialize(payload: unknown): string | null {
  if (payload == null) return null;
  try {
    return JSON.stringify(payload);
  } catch {
    return null;
  }
}

function toState<T>(outcome: MlOutcome<T>): MlState<T> {
  return outcome.available
    ? { status: 'ready', data: outcome.result, reason: null }
    : { status: 'unavailable', data: null, reason: outcome.reason };
}

function useMlRequest<K extends MlRouteKind, M extends string>(
  kind: K,
  module: M,
  payload: MlPayload<K, M> | null,
): MlState<MlResult<K, M>> {
  const runtime = useAppRuntime();
  const { gate, owner } = useMlGate(kind);
  const body = serialize(payload);
  // The payload's JSON is the identity: a fresh object literal per render with
  // the same content must not re-ask, and a changed one must.
  const requestKey =
    gate === 'open' && owner && body !== null ? `${owner}\0${kind}\0${module}\0${body}` : null;
  const query = useAccountQuery(
    requestKey && body !== null
      ? accountQuery<MlOutcome<MlResult<K, M>>>(
          ['ml', kind, module, owner, body],
          () => {
            const parsed: unknown = JSON.parse(body);
            return (
              kind === 'insights'
                ? fetchMlInsight(module as MlInsightModule, parsed as never, runtime)
                : fetchMlTool(module as MlToolModule, parsed as never, runtime)
            ) as Promise<MlOutcome<MlResult<K, M>>>;
          },
          { staleTime: Infinity },
        )
      : null,
  );

  if (gate === 'plan' && body !== null) return PLAN_LOCKED;
  if (!requestKey) return IDLE;
  if (query.isPending || !query.data) return LOADING;
  return toState(query.data);
}

/** A personal insight; `payload: null` keeps it idle (nothing to ask yet). */
export function useMlInsight<M extends MlInsightModule>(
  module: M,
  payload: MlPayload<'insights', M> | null,
): MlState<MlResult<'insights', M>> {
  return useMlRequest('insights', module, payload);
}

/** A text/code tool for the signed-in learner; `payload: null` keeps it idle. */
export function useMlTool<M extends MlToolModule>(
  module: M,
  payload: MlPayload<'tools', M> | null,
): MlState<MlResult<'tools', M>> {
  return useMlRequest('tools', module, payload);
}
