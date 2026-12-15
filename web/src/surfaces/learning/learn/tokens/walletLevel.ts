/**
 * How close a metered wallet is to empty.
 *
 * Every wallet surface used to be binary at `balance <= 0`: a learner went from
 * "fine" to "walled" with nothing in between, so the first time they heard about
 * the meter was the moment it stopped them. These levels are the in-between —
 * the chip, the dashboard card and the nudge bar all read the same verdict, so
 * "running low" means one thing everywhere it is said.
 *
 * Shares of the ALLOWANCE rather than counts, so an operator repricing the
 * allowance moves every threshold with it. Rollover can push a balance above
 * the allowance; that only ever reads as 'ok', which is the truth.
 */
export type WalletLevel = 'ok' | 'low' | 'critical' | 'empty';

/** Below a quarter of the monthly allowance the wallet is worth mentioning. */
const WALLET_LOW_BELOW = 0.25;

/**
 * Below a tenth it is worth interrupting for. Shared with the auto-unlock
 * consent re-ask (premium/autoUnlock.ts): the moment the product stops spending
 * silently is the same moment it should say why.
 */
export const WALLET_CRITICAL_BELOW = 0.1;

export interface WalletReading {
  balance: number;
  /** Tokens per period; 0 when unknown, which disables the two soft levels. */
  allowance: number;
  /** Cheapest active price, or null when no price list has loaded. */
  cheapestCost?: number | null;
}

/** First balance that reads as `level`, for copy that names the line. */
export function walletThreshold(
  allowance: number,
  level: Extract<WalletLevel, 'low' | 'critical'>,
): number {
  if (allowance <= 0) return 0;
  return Math.ceil(allowance * (level === 'low' ? WALLET_LOW_BELOW : WALLET_CRITICAL_BELOW));
}

export function walletLevelOf({ balance, allowance, cheapestCost }: WalletReading): WalletLevel {
  // "Empty" is "cannot buy anything", not only a literal zero: two tokens
  // against a three-token trace is a wallet that opens nothing priced at three,
  // but it still runs code, so only the CHEAPEST price decides this.
  if (balance <= 0) return 'empty';
  if (typeof cheapestCost === 'number' && cheapestCost > 0 && balance < cheapestCost) {
    return 'empty';
  }
  if (allowance <= 0) return 'ok';
  if (balance < walletThreshold(allowance, 'critical')) return 'critical';
  if (balance < walletThreshold(allowance, 'low')) return 'low';
  return 'ok';
}

const LEVEL_RANK: Record<WalletLevel, number> = { ok: 0, low: 1, critical: 2, empty: 3 };

/** True when `next` is a worse state than `previous` — the only time to re-nudge. */
export function walletLevelWorsened(previous: WalletLevel, next: WalletLevel): boolean {
  return LEVEL_RANK[next] > LEVEL_RANK[previous];
}

const DAY_MS = 86_400_000;
/** A projection off a handful of tokens or a few hours is noise, not a forecast. */
const MIN_SPENT_FOR_PROJECTION = 10;
const MIN_DAYS_FOR_PROJECTION = 2;

export interface WalletBurn {
  balance: number;
  /** Tokens debited this period. */
  spent: number;
  /** First debit of the period — the pace is measured from here, not the 1st. */
  firstSpendAt: Date | null;
  periodEnd: Date | null;
  now?: Date;
}

/**
 * When the balance reaches zero at this period's pace, or null when it will not
 * before the next allowance lands (or there is too little history to say).
 *
 * Measured from the FIRST SPEND rather than the period start: a learner who
 * joined on the 20th and spent 60 tokens in three days is burning 20 a day, not
 * 60 over twenty-three.
 */
export function projectWalletRunOut({
  balance,
  spent,
  firstSpendAt,
  periodEnd,
  now = new Date(),
}: WalletBurn): Date | null {
  if (balance <= 0 || spent < MIN_SPENT_FOR_PROJECTION || !firstSpendAt) return null;
  const elapsedDays = (now.getTime() - firstSpendAt.getTime()) / DAY_MS;
  if (!Number.isFinite(elapsedDays) || elapsedDays < MIN_DAYS_FOR_PROJECTION) return null;
  const perDay = spent / elapsedDays;
  if (perDay <= 0) return null;
  const runOut = new Date(now.getTime() + (balance / perDay) * DAY_MS);
  if (periodEnd && runOut.getTime() >= periodEnd.getTime()) return null;
  return runOut;
}
