import { useCallback, useRef, useState } from 'react';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { planPayloadUnread } from '@linearbits/shared/billing/helpers';
import { CoinsIcon, Loader2Icon, TriangleAlertIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import type { TokenUnlockActionKey, TokenUnlockTargetKind } from '@/platform/api/tokensApi';
import { openAuthDialog } from '@/platform/session/authDialogStore';
import { useStaffAccess } from '@/store/billing/staffAccess';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { insufficientTokenMessage } from '@/lib/run/runToken';
import { useTokens } from '@/hooks/useTokens';

type Props = {
  action: TokenUnlockActionKey;
  targetKind: TokenUnlockTargetKind;
  targetId: string;
  /** What the token buys, e.g. "this problem", "the Sorting Dojo". */
  label: string;
  /** Called after the unlock lands, to open what was just paid for. */
  onUnlocked?: () => void;
  compact?: boolean;
  className?: string;
};

/**
 * "Spend N tokens" CTA for one locked target.
 *
 * Renders nothing unless spending is actually possible — no tokens configured
 * for the action, an unaffordable balance, or an unlimited plan all mean the
 * viewer should be seeing a different control (the upgrade pitch, or the
 * content itself). A dead button that explains why it is dead is worse than the
 * upgrade path it would be standing in front of.
 */
export function TokenUnlockButton({
  action,
  targetKind,
  targetId,
  label,
  onUnlocked,
  compact,
  className,
}: Props) {
  const tokens = useTokens();
  const staff = useStaffAccess();
  const spendingOn = useFeatureFlag('token_unlocks');
  const entitlements = useOptionalEntitlements();
  const planUnconfirmed = entitlements?.meError === true;
  const planStillUnread = planPayloadUnread(entitlements);
  // Hosts keep this mounted while the learner pages from one locked target to
  // the next, so the busy and error states belong to the target they were for.
  const targetKey = `${action}\0${targetKind}\0${targetId}`;
  const currentKey = useRef(targetKey);
  currentKey.current = targetKey;
  const [busyKey, setBusyKey] = useState<string | null>(null);
  const inFlight = useRef(new Set<string>());
  const [failure, setFailure] = useState<{ key: string; message: string } | null>(null);
  const busy = busyKey === targetKey;
  const error = failure?.key === targetKey ? failure.message : null;

  const cost = tokens.costOf(action);

  const onSpend = useCallback(async () => {
    const key = targetKey;
    if (inFlight.current.has(key)) return;
    const setError = (message: string | null) =>
      setFailure(message === null ? null : { key, message });
    if (planUnconfirmed) {
      setError('We could not confirm your plan just now. Nothing was spent.');
      return;
    }
    inFlight.current.add(key);
    setBusyKey(key);
    setError(null);
    let outcome: Awaited<ReturnType<typeof tokens.spend>>;
    try {
      outcome = await tokens.spend(action, targetId);
    } catch {
      setError('Could not spend tokens. Try again.');
      return;
    } finally {
      inFlight.current.delete(key);
      setBusyKey((current) => (current === key ? null : current));
    }
    if (outcome.ok) {
      // Opening a target the learner has already paged away from would pull them back.
      if (currentKey.current === key) onUnlocked?.();
      return;
    }
    // The button only renders for a signed-in wallet, so a 401 means the
    // session died on the click. Retrying the spend cannot fix that.
    if (outcome.reason === 'signed-out') {
      openAuthDialog({ tab: 'login', source: 'token-spend-session-expired' });
      setError('Sign in again to spend this token. Nothing was spent.');
      return;
    }
    setError(
      outcome.reason === 'insufficient'
        ? typeof outcome.balance === 'number'
          ? insufficientTokenMessage(outcome.balance, outcome.cost)
          : 'Not enough tokens left this period.'
        : 'Could not spend tokens. Try again.',
    );
  }, [action, onUnlocked, planUnconfirmed, targetId, targetKey, tokens]);

  if (!spendingOn || staff || !tokens.available || tokens.unlimited) return null;
  if (planStillUnread) {
    return (
      <p role="status" className="text-[length:var(--fs-2xs)] text-ink3">
        Checking your plan…
      </p>
    );
  }
  if (planUnconfirmed) {
    return (
      <p role="status" className="text-[length:var(--fs-2xs)] text-ink3">
        We could not confirm your plan just now. Nothing was spent.
      </p>
    );
  }
  // A refusal reloads the balance before this paints. Once the number is below
  // the price the button hides, and the explanation hid with it.
  if (
    error &&
    (cost === null || cost <= 0 || tokens.isUnlocked(targetKind, targetId) || tokens.balance < cost)
  ) {
    return (
      <p role="alert" className="flex items-center gap-1 text-[length:var(--fs-2xs)] text-bad">
        <TriangleAlertIcon className="h-3 w-3 shrink-0" /> {error}
      </p>
    );
  }
  if (cost === null || cost <= 0) return null;
  if (tokens.isUnlocked(targetKind, targetId)) return null;
  if (tokens.balance < cost) return null;

  const remaining = tokens.balance - cost;
  const plural = (n: number) => (n === 1 ? 'token' : 'tokens');

  return (
    <div className={cn('inline-flex flex-col items-start gap-1', className)}>
      <button
        tabIndex={busy ? -1 : 0}
        type="button"
        onClick={() => void onSpend()}
        disabled={busy}
        data-testid="token-unlock-button"
        className={cn(
          'inline-flex items-center gap-1.5 rounded-lg bg-accent font-semibold text-[var(--accent-contrast)] disabled:opacity-60',
          compact
            ? 'px-2 py-0.5 text-[length:var(--fs-2xs)]'
            : 'px-2.5 py-1 text-[length:var(--fs-xs)]',
        )}
      >
        {busy ? (
          <Loader2Icon className="h-3 w-3 animate-spin" />
        ) : (
          <CoinsIcon className="h-3 w-3" aria-hidden />
        )}
        {busy ? 'Opening…' : `Open ${label} for ${cost} ${plural(cost)}`}
      </button>
      {busy ? null : (
        <p className="text-[length:var(--fs-2xs)] text-ink3">
          {tokens.balance.toLocaleString()} {plural(tokens.balance)} left ·{' '}
          {remaining.toLocaleString()} after this
        </p>
      )}
      {error ? (
        <p role="alert" className="flex items-center gap-1 text-[length:var(--fs-2xs)] text-bad">
          <TriangleAlertIcon className="h-3 w-3 shrink-0" /> {error}
        </p>
      ) : null}
    </div>
  );
}
