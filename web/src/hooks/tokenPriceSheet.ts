import { useMemo, useSyncExternalStore } from 'react';
import { useTokens } from './useTokens';
import { getTokensSnapshot, subscribeTokens } from '@/store/billing/tokensStore';

/**
 * The token price sheet, exactly as the server publishes it.
 *
 * Costs are operator data: `GET /api/learning/tokens` returns the ACTIVE
 * prices, and migration 270 deactivated every learning price (problems,
 * runs, dojos, debug traces, timed assessments). So an empty or absent list
 * means nothing is priced — there is deliberately no client-side fallback
 * sheet. Rows exist only when an operator prices an action again.
 */
interface TokenPriceRow {
  actionKey: string;
  label: string;
  detail: string;
  cost: number;
}

/**
 * Display copy for actions the server may price. Never a cost: a row only
 * exists when the server sends one, and this fills in a missing label.
 */
const ACTION_COPY: readonly Omit<TokenPriceRow, 'cost'>[] = [
  {
    actionKey: 'problem_unlock',
    label: 'Open a problem',
    detail:
      'The problem, its solutions and alternate approaches, scenes, and memory room for the token period.',
  },
  {
    actionKey: 'code_run',
    label: 'Run your code',
    detail: 'One sandbox execution against the tests. Nothing is unlocked; nothing is kept.',
  },
  {
    actionKey: 'dojo_session',
    label: 'Play a Recall Dojo',
    detail: "One problem's Recall Dojo for the rest of the token period.",
  },
  {
    actionKey: 'debug_trace',
    label: 'Step through a debug session',
    detail: 'One execution you can pause, step and inspect.',
  },
  {
    actionKey: 'timed_assessment',
    label: 'Take a timed assessment',
    detail: 'One timed assessment for the rest of the token period.',
  },
];

/** Display order for a live sheet; anything the server adds follows it. */
const SHEET_ORDER = ACTION_COPY.map((row) => row.actionKey);

export interface TokenPriceSheet {
  rows: TokenPriceRow[];
  /**
   * Tokens per period for this viewer as the server reports it, or 0 when no
   * wallet has loaded. Always 0 on an unlimited plan.
   */
  allowance: number;
  /** True once the server priced at least one action. */
  live: boolean;
  /**
   * Paid plans and admins never spend, so a cost shown to them is noise at
   * best and a false claim at worst. Callers hide token chrome on this.
   */
  unlimited: boolean;
}

/** "1 token" / "3 tokens" — the unit label used wherever a cost is quoted. */
export function tokenCostLabel(cost: number): string {
  return `${cost} ${cost === 1 ? 'token' : 'tokens'}`;
}

function humanizeAction(actionKey: string): string {
  const words = actionKey.replace(/_/g, ' ');
  return words.charAt(0).toUpperCase() + words.slice(1);
}

/**
 * The server's price sheet, for surfaces that quote a price.
 *
 * `useTokens` is what actually loads the wallet (and claims the period's
 * allowance server-side); the raw snapshot is read alongside it because the
 * hook exposes costs one action at a time and this surface needs the whole
 * list, including actions a client build has never heard of.
 */
export function useTokenPriceSheet(): TokenPriceSheet {
  const tokens = useTokens();
  const snapshot = useSyncExternalStore(subscribeTokens, getTokensSnapshot, getTokensSnapshot);
  // A refresh sets status back to 'loading' and keeps the balance already on
  // screen, so the prices already read stay valid through it.
  const state =
    tokens.available && (snapshot.status === 'ready' || snapshot.status === 'loading')
      ? (snapshot.state ?? null)
      : null;
  const unlimited = tokens.unlimited;

  return useMemo(() => {
    // A zero cost is not a price; an absent list means nothing is priced.
    const prices = (state?.prices ?? []).filter((price) => price.cost > 0);
    const allowance = unlimited ? 0 : (state?.allowance ?? 0);
    if (!prices.length) {
      return { rows: [], allowance, live: false, unlimited };
    }
    // The live list decides which rows exist; local copy only fills in blanks.
    const published = new Map(ACTION_COPY.map((row) => [row.actionKey, row]));
    const rows: TokenPriceRow[] = prices
      .map((price) => {
        const key = String(price.action_key);
        const fallback = published.get(key);
        return {
          actionKey: key,
          label: price.display_name?.trim() || fallback?.label || humanizeAction(key),
          detail: price.description?.trim() || fallback?.detail || '',
          cost: price.cost,
        };
      })
      .sort((a, b) => {
        const rankA = SHEET_ORDER.indexOf(a.actionKey);
        const rankB = SHEET_ORDER.indexOf(b.actionKey);
        return (
          (rankA === -1 ? SHEET_ORDER.length : rankA) - (rankB === -1 ? SHEET_ORDER.length : rankB)
        );
      });
    return { rows, allowance, live: true, unlimited };
  }, [state, unlimited]);
}

/**
 * Feature-matrix keys a free account can buy OUTRIGHT, and the action it spends
 * to do it. Only actions the price sheet actually sells belong here.
 */
const FEATURE_TOKEN_ACTION: Record<string, string> = {
  premium_content: 'problem_unlock',
  dojo: 'dojo_session',
  debug_trace: 'debug_trace',
  timed_assessments: 'timed_assessment',
};

/**
 * Keys no token buys on its own, and the purchase they ride in on. A priced
 * problem unlock opens the problem WHOLE — its alternative approaches, its
 * scenes and its memory room arrive with it — so quoting these as separate
 * line items would advertise a purchase the product will not take.
 */
const FEATURE_BUNDLED_INTO: Record<string, string> = {
  extra_solutions: 'problem_unlock',
  problem_scenes: 'problem_unlock',
};

/** Keys every account holds outright but may still spend on per use, when priced. */
const FEATURE_PER_USE: Record<string, { action: string; unit: string }> = {
  dojo: { action: 'dojo_session', unit: 'a game' },
};

/** True when tokens reach this key only through another purchase. */
export function isTokenBundledFeature(key: string): boolean {
  return key in FEATURE_BUNDLED_INTO;
}

/** What a free cell owes: a price of its own, or the purchase it comes with. */
export type FeatureTokenPrice =
  | { kind: 'cost'; label: string }
  | { kind: 'bundled'; label: string; boughtWith: string };

/**
 * Resolver for the comparison matrix: what the free plan pays for an
 * entitlement it does not hold, or null when tokens cannot buy it at all.
 */
export function featureTokenPricer(
  sheet: TokenPriceSheet,
): (key: string) => FeatureTokenPrice | null {
  const costs = new Map(sheet.rows.map((row) => [row.actionKey, row.cost]));
  return (key: string) => {
    const bundle = FEATURE_BUNDLED_INTO[key];
    if (bundle) {
      const cost = costs.get(bundle);
      // The parent action is off tokens entirely — there is no purchase left
      // for this row to ride on, so it has no token story to tell.
      return cost === undefined
        ? null
        : { kind: 'bundled', label: 'With the problem', boughtWith: tokenCostLabel(cost) };
    }
    // Entitlement keys map onto an action; a caller may also pass an action key
    // straight through, which is how the matrix prices running code — there is
    // no entitlement key for execution at all.
    const cost = costs.get(FEATURE_TOKEN_ACTION[key] ?? key);
    return cost === undefined ? null : { kind: 'cost', label: tokenCostLabel(cost) };
  };
}

/**
 * Per-use price for a row the plan does grant, e.g. "2 tokens a game", or null
 * when holding the key is the whole story.
 */
export function featurePerUseLabel(sheet: TokenPriceSheet): (key: string) => string | null {
  const costs = new Map(sheet.rows.map((row) => [row.actionKey, row.cost]));
  return (key: string) => {
    const meter = FEATURE_PER_USE[key];
    if (!meter) return null;
    const cost = costs.get(meter.action);
    return cost === undefined ? null : `${tokenCostLabel(cost)} ${meter.unit}`;
  };
}
