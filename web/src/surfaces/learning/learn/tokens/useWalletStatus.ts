import { useMemo, useSyncExternalStore } from 'react';
import type { TokenUsage } from '@/platform/api/tokensApi';
import { getTokensSnapshot, subscribeTokens } from '@/store/billing/tokensStore';
import { useTokens } from '@/hooks/useTokens';
import { projectWalletRunOut, walletLevelOf, type WalletLevel } from './walletLevel';

export interface WalletStatus {
  /**
   * A metered balance is actually known: signed in, not unlimited, wallet
   * loaded. Everything below is only a statement about the viewer when this is
   * true — a guest, a Pro subscriber and a wallet that failed to load all read
   * `metered: false`, and none of them may be told they are running low.
   */
  metered: boolean;
  level: WalletLevel;
  balance: number;
  allowance: number;
  /** "month:2026-09" — what a once-per-period nudge keys its memory on. */
  periodRef: string | null;
  periodEnd: Date | null;
  /** This period's debits, or null on an API that does not report them yet. */
  usage: TokenUsage | null;
  /** When the balance runs out at this period's pace; null when it will not. */
  runOutOn: Date | null;
}

const UNMETERED: WalletStatus = {
  metered: false,
  level: 'ok',
  balance: 0,
  allowance: 0,
  periodRef: null,
  periodEnd: null,
  usage: null,
  runOutOn: null,
};

function parseTime(value: string | undefined): Date | null {
  if (!value) return null;
  const at = new Date(value);
  return Number.isNaN(at.getTime()) ? null : at;
}

/**
 * The wallet's standing, for every surface that says something about it.
 *
 * `useTokens` answers "can this be bought"; this answers "how is the wallet
 * doing". It is a separate hook rather than more fields on `TokensApi` because
 * the raw snapshot carries what that API flattens away — the whole price list,
 * the period key, the usage summary — and the chip, the dashboard card and the
 * nudge bar must agree on one level rather than each deriving their own.
 */
export function useWalletStatus(): WalletStatus {
  const tokens = useTokens();
  const snapshot = useSyncExternalStore(subscribeTokens, getTokensSnapshot, getTokensSnapshot);
  // `available` is derived from the account-matched snapshot, so when it holds
  // the raw snapshot below is that same account's — never a previous viewer's.
  const state = tokens.available && !tokens.unlimited ? snapshot.state : null;
  const { balance, allowance, periodEnd } = tokens;

  return useMemo(() => {
    if (!state) return UNMETERED;
    const costs = state.prices.map((price) => price.cost).filter((cost) => cost > 0);
    const usage = state.usage ?? null;
    return {
      metered: true,
      level: walletLevelOf({
        balance,
        allowance,
        cheapestCost: costs.length ? Math.min(...costs) : null,
      }),
      balance,
      allowance,
      periodRef: state.period_ref || null,
      periodEnd,
      usage,
      runOutOn: usage
        ? projectWalletRunOut({
            balance,
            spent: usage.spent,
            firstSpendAt: parseTime(usage.first_spend_at),
            periodEnd,
          })
        : null,
    };
  }, [allowance, balance, periodEnd, state]);
}
