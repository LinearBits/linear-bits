import {
  platformAuthRequest,
  platformFetchStatus,
  type FetchResult,
} from '@linearbits/shared/api/client';

/**
 * One priced action from `billing.token_prices`. Rows are seeded by migration
 * and never created from the console: `target_kind` decides whether a spend
 * writes an unlock grant or only debits, so inventing one would be how a
 * consumable becomes an unlimited unlock. An inactive row is off the meter —
 * that surface returns to its pre-token gating — which makes `active` the
 * product's kill switch for each priced action.
 */
export type TokenPrice = {
  action_key: string;
  target_kind: string;
  cost: number;
  display_name: string;
  description?: string;
  active: boolean;
};

export type TokenPriceUpdate = Partial<Pick<TokenPrice, 'cost' | 'active' | 'display_name'>> & {
  description?: string;
};

type LearnTokenLedgerEntry = {
  id: number;
  delta: number;
  reason: string;
  ref_id?: string;
  period_ref?: string;
  created_at: string;
};

export type LearnTokenWallet = {
  profile_id: string;
  plan_id: string;
  balance: number;
  allowance: number;
  cap: number;
  unlimited: boolean;
  period_ref?: string;
  period_end?: string;
  ledger: LearnTokenLedgerEntry[];
  unlocks: unknown[];
};

export async function fetchTokenPrices(): Promise<FetchResult<TokenPrice[]>> {
  const res = await platformFetchStatus<{ prices: TokenPrice[] }>(
    '/api/admin/billing/token-prices',
  );
  if (!res.ok) return res;
  if (!Array.isArray(res.data?.prices)) {
    return { ok: false, status: res.status, error: 'Token prices response was incomplete' };
  }
  return { ...res, data: res.data.prices };
}

export function updateTokenPrice(action: string, patch: TokenPriceUpdate) {
  return platformAuthRequest<{ ok: boolean; action_key: string }>(
    `/api/admin/billing/token-prices/${encodeURIComponent(action)}`,
    { method: 'PUT', body: JSON.stringify(patch) },
  );
}

export async function fetchLearnTokenWallet(
  userId: string,
): Promise<FetchResult<LearnTokenWallet>> {
  const res = await platformFetchStatus<LearnTokenWallet>(
    `/api/admin/users/${encodeURIComponent(userId)}/learn-tokens`,
  );
  if (!res.ok) return res;
  return {
    ...res,
    data: { ...res.data, ledger: res.data?.ledger ?? [], unlocks: res.data?.unlocks ?? [] },
  };
}

/**
 * Signed correction to a wallet. The idempotency key makes a double-click land
 * once: the server derives the ledger ref from it, so the caller mints one per
 * submitted form, not per network attempt.
 */
export function adjustLearnTokens(
  userId: string,
  input: { delta: number; reason: string },
  idempotencyKey: string,
) {
  return platformAuthRequest<{ ok: boolean; balance: number; delta: number }>(
    `/api/admin/users/${encodeURIComponent(userId)}/learn-tokens`,
    {
      method: 'POST',
      headers: { 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify(input),
    },
  );
}
