import {
  isProOnlyUnlockHint,
  unlockHintForVerdict,
  type CatalogLockVerdict,
} from '@/content/catalogLock';
import type { Item, ItemKind } from '@/content/types';
import { cn } from '@/lib/utils/cn';
import { normalizePlanId, planDisplayName } from '@/platform';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { planPayloadUnread } from '@linearbits/shared/billing/helpers';
import { useAuthOptional } from '@/platform/session/authContext';
import { tokenCostLabel } from '@/hooks/tokenPriceSheet';
import { TOKEN_ACTION_PROBLEM_UNLOCK } from '@/surfaces/learning/learn/tokens/tokenActions';
import { useTokens } from '@/hooks/useTokens';

/** Why the chip is showing — drives color so Sign in and Pro never look alike. */
export type LockChipKind = 'sign-in' | 'plan' | 'locked';

export function lockChipKind(unlock: Item['unlock']): LockChipKind {
  if (isProOnlyUnlockHint(unlock)) return 'plan';
  if (unlock?.requires_auth) return 'sign-in';
  if (unlock?.required_plan || unlock?.min_plan) return 'plan';
  return 'locked';
}

/** Shared by the chip and the compact unlock badge so the two never drift. */
export const LOCK_CHIP_TONE: Record<LockChipKind, string> = {
  // Account wall: same accent family as the sign-in CTA, never a paywall amber.
  'sign-in': 'border-accent/40 bg-accent/10 text-accent',
  // Paid wall: warn, the counterpart to the free chip's good.
  plan: 'border-warn/40 bg-warn/10 text-warn',
  locked: 'border-edge bg-panel/90 text-ink3',
};

const GLYPH = {
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.5,
  strokeLinecap: 'round',
  strokeLinejoin: 'round',
} as const;

/** Door + incoming arrow — reads at the 12px table mark. */
function SignInGlyph({ className }: { className?: string | undefined }) {
  return (
    <svg
      viewBox="0 0 16 16"
      width="12"
      height="12"
      aria-hidden
      focusable="false"
      data-lock-icon="sign-in"
      className={className}
    >
      <path
        {...GLYPH}
        d="M9.2 3.1h2.15A1.45 1.45 0 0 1 12.8 4.55v6.9A1.45 1.45 0 0 1 11.35 12.9H9.2"
      />
      <path {...GLYPH} d="M2.4 8h6.35M6.55 5.55 8.75 8l-2.2 2.45" />
    </svg>
  );
}

/** Padlock — same 16-unit grid as the sign-in mark. */
function LockGlyph({ className }: { className?: string | undefined }) {
  return (
    <svg
      viewBox="0 0 16 16"
      width="12"
      height="12"
      aria-hidden
      focusable="false"
      data-lock-icon="lock"
      className={className}
    >
      <rect {...GLYPH} x="3.15" y="7.05" width="9.7" height="6.2" rx="1.35" />
      <path {...GLYPH} d="M5.4 7.05V5.3a2.6 2.6 0 0 1 5.2 0v1.75" />
      <circle cx="8" cy="10.15" r="0.7" fill="currentColor" stroke="none" />
    </svg>
  );
}

function LockChipGlyph({
  kind,
  className,
}: {
  kind: LockChipKind;
  className?: string | undefined;
}) {
  return kind === 'sign-in' ? (
    <SignInGlyph className={className} />
  ) : (
    <LockGlyph className={className} />
  );
}

/**
 * Non-interactive "this needs a plan" marker for catalog rows and cards.
 *
 * Deliberately not a button: opening a locked item already asks the navigation
 * layer to show the in-context plan dialog, so a nested CTA would duplicate
 * that action and produce invalid markup inside the row/card buttons that host
 * it.
 */
type ContentLockChipProps = {
  unlock: Item['unlock'];
  /** Free problems can open with a token; Pro problems require Pro. */
  itemKind?: ItemKind | undefined;
  className?: string;
  /** Table cells: glyph only. The host already names the wall in its aria label. */
  iconOnly?: boolean;
  /**
   * List hosts that already read the plan hold and the live problem-unlock cost
   * once for every row pass both, so each locked row skips those hooks. Either
   * one missing makes the chip read them itself.
   */
  hold?: LockHold;
  tokenCost?: number | null;
} & { 'data-testid'?: string };

export function ContentLockChip({ hold, tokenCost, ...props }: ContentLockChipProps) {
  if (hold !== undefined && tokenCost !== undefined) {
    return <LockChipView {...props} hold={hold} tokenCost={tokenCost} />;
  }
  return <LiveContentLockChip {...props} />;
}

function LiveContentLockChip(props: Omit<ContentLockChipProps, 'hold' | 'tokenCost'>) {
  const hold = useLockHold();
  const tokenCost = useQuotedProblemTokenCost(props.itemKind, props.unlock);
  return <LockChipView {...props} hold={hold} tokenCost={tokenCost} />;
}

function LockChipView({
  unlock,
  itemKind,
  className,
  iconOnly = false,
  hold,
  tokenCost,
  ...rest
}: Omit<ContentLockChipProps, 'hold' | 'tokenCost'> & {
  hold: LockHold;
  tokenCost: number | null;
}) {
  const kind = lockChipKind(unlock);
  const label =
    hold === 'pending'
      ? 'Checking…'
      : hold === 'unconfirmed'
        ? 'Unconfirmed'
        : lockChipLabel(unlock, itemKind, tokenCost);
  return (
    <span
      // Hidden from AT on purpose: every host puts the same information in the
      // row/card's own accessible name via `lockAriaSuffix`, so exposing the
      // chip too would announce a bare "Pro" a second time.
      aria-hidden
      className={cn(
        'inline-flex shrink-0 items-center rounded-full border font-semibold uppercase tracking-wide [-webkit-backdrop-filter:blur(4px)] backdrop-blur-sm transition-all duration-150',
        iconOnly
          ? 'justify-center gap-0 px-0 py-0'
          : 'gap-1 px-2 py-0.5 text-[length:var(--fs-2xs)]',
        LOCK_CHIP_TONE[kind],
        className,
      )}
      data-lock={kind}
      title={iconOnly ? label : undefined}
      {...rest}
    >
      <LockChipGlyph kind={kind} className="h-3 w-3" />
      {iconOnly ? null : label}
    </span>
  );
}

/** Why a signed-in lock must not name a plan or a token price yet. */
export type LockHold = 'pending' | 'unconfirmed' | null;

/** Pending while billing has not answered; unconfirmed when that read failed. */
export function useLockHold(): LockHold {
  const auth = useAuthOptional();
  const entitlements = useOptionalEntitlements();
  const signedIn = !!auth?.profile && !auth.isAnonymous;
  if (!signedIn) return null;
  if (planPayloadUnread(entitlements)) return 'pending';
  if (entitlements?.meError === true) return 'unconfirmed';
  return null;
}

/**
 * List/card recipe: verdict → chip unlock hint + aria suffix.
 * Prefer this over painted `item.locked` alone (static-catalog guests).
 */
export function catalogLockPresentation(
  item: Partial<Pick<Item, 'id' | 'kind' | 'pluginId' | 'unlock' | 'accessTier'>> | undefined,
  verdict: CatalogLockVerdict,
  hold: LockHold = null,
): { locked: boolean; unlock: Item['unlock']; ariaSuffix: string } {
  if (!verdict.locked && !verdict.reason) {
    return { locked: false, unlock: undefined, ariaSuffix: '' };
  }
  const hint = unlockHintForVerdict(item, verdict);
  return {
    locked: true,
    unlock: hint,
    ariaSuffix: lockAriaSuffix(
      {
        locked: true,
        unlock: hint,
        ...(item?.kind ? { kind: item.kind } : {}),
      },
      hold,
    ),
  };
}

/** Chip label from paywall metadata: every denial is a wall. */
export function lockPlanLabel(unlock: Item['unlock']): string {
  if (isProOnlyUnlockHint(unlock)) return 'Pro';
  if (unlock?.requires_auth) return 'Sign in';
  const plan = unlock?.required_plan ?? unlock?.min_plan;
  if (!plan) return 'Locked';
  const known = normalizePlanId(plan);
  // normalizePlanId collapses anything it does not recognize to 'free', so an
  // unknown id is title-cased as written rather than mislabeled "Free".
  return known === 'free' && plan.toLowerCase() !== 'free'
    ? `${plan.charAt(0).toUpperCase()}${plan.slice(1)}`
    : planDisplayName(known);
}

/**
 * Live problem-unlock cost, once the wallet has it and the server still prices
 * the action. Otherwise null, and the chip names the plan instead.
 */
function useQuotedProblemTokenCost(
  itemKind: ItemKind | undefined,
  unlock: Item['unlock'],
): number | null {
  const tokens = useTokens();
  if (itemKind !== 'problem' || lockChipKind(unlock) !== 'plan' || isProOnlyUnlockHint(unlock))
    return null;
  if (!tokens.available || tokens.unlimited) return null;
  const cost = tokens.costOf(TOKEN_ACTION_PROBLEM_UNLOCK);
  return typeof cost === 'number' && cost > 0 ? cost : null;
}

/** One problem-unlock price for a whole list. The action is not per row. */
export function useLiveProblemUnlockCost(): number | null {
  return useQuotedProblemTokenCost('problem', { min_plan: 'pro' });
}

/** Live balance once the wallet has answered. Guests stay null so a zero is not a shortfall. */
export function useLiveProblemUnlockBalance(): number | null {
  const tokens = useTokens();
  if (!tokens.available || tokens.unlimited) return null;
  return tokens.balance;
}

export function lockChipLabel(
  unlock: Item['unlock'],
  itemKind?: ItemKind,
  tokenCost?: number | null,
): string {
  if (itemKind === 'problem' && isProOnlyUnlockHint(unlock)) return lockPlanLabel(unlock);
  // Learning tokens are retired (migration 270): a price shows only while the
  // server still publishes one; otherwise the chip names the plan that opens it.
  if (
    itemKind === 'problem' &&
    lockChipKind(unlock) === 'plan' &&
    typeof tokenCost === 'number' &&
    tokenCost > 0
  ) {
    return tokenCostLabel(tokenCost);
  }
  return lockPlanLabel(unlock);
}

/** Hover copy. The chip itself stays short; the card must not name a price during a hold. */
export function lockHoverLabel(
  unlock: Item['unlock'],
  itemKind: ItemKind | undefined,
  hold: LockHold,
  tokenCost?: number | null,
  tokenBalance?: number | null,
): string {
  if (hold === 'pending') return 'Checking your plan';
  if (hold === 'unconfirmed') return 'We could not confirm your plan';
  if (
    itemKind === 'problem' &&
    !isProOnlyUnlockHint(unlock) &&
    lockChipKind(unlock) === 'plan' &&
    typeof tokenBalance === 'number' &&
    tokenBalance > 0 &&
    typeof tokenCost === 'number' &&
    tokenCost > tokenBalance
  ) {
    return `${tokenCostLabel(tokenBalance)} left cannot cover it`;
  }
  return lockChipLabel(unlock, itemKind, tokenCost);
}

/**
 * Screen-reader suffix for a row/card label, e.g. `, locked — Pro plan`, or
 * `, locked — sign in to unlock` for guest-only locks. Learning tokens are
 * retired (migration 270), so a plan-locked problem names its plan, never a
 * token price.
 */
export function lockAriaSuffix(
  item: Pick<Item, 'locked' | 'unlock'> & Partial<Pick<Item, 'kind'>>,
  hold: LockHold = null,
): string {
  if (!item.locked) return '';
  if (hold === 'pending') return ', locked — checking your plan';
  if (hold === 'unconfirmed') return ', locked — plan could not be confirmed';
  if (item.kind === 'problem' && isProOnlyUnlockHint(item.unlock)) {
    return `, locked — ${lockPlanLabel(item.unlock)} plan`;
  }
  if (item.unlock?.requires_auth) return ', locked — sign in to unlock';
  const plan = item.unlock?.required_plan ?? item.unlock?.min_plan;
  return plan ? `, locked — ${lockPlanLabel(item.unlock)} plan` : ', locked';
}
