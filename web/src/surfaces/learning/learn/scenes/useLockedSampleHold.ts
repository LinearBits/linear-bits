import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { planPayloadUnread } from '@linearbits/shared/billing/helpers';
import type { UnlockOffer } from '@/surfaces/learning/learn/premium/unlockOutcome';
import { useTokens } from '@/hooks/useTokens';
import { lockedSceneChoiceLabel } from './sceneLock';

/**
 * Why a locked plate cannot offer its unlock yet. A read still in flight is
 * waited out; a failed plan or wallet read is re-read instead of opening a
 * spend the prompt would only refuse.
 */
export type LockedSampleHold =
  | 'wallet-pending'
  | 'plan-pending'
  | 'plan-unconfirmed'
  | 'balance-unread'
  | null;

export function lockedSampleLabel(
  title: string,
  hold: LockedSampleHold,
  offer: Pick<UnlockOffer, 'cost' | 'balance'>,
): string {
  switch (hold) {
    case 'wallet-pending':
      return `${title} is locked — checking your tokens`;
    case 'plan-pending':
      return `${title} is locked — checking your plan`;
    case 'plan-unconfirmed':
      return `${title} is locked — plan could not be confirmed`;
    case 'balance-unread':
      return `${title} — token balance could not be read`;
    default:
      return lockedSceneChoiceLabel(title, offer.cost, offer.balance);
  }
}

/**
 * The shared answer for every scene picker that shows locked plates, so the
 * Scene Book leaf and the recall dialog cannot drift. `resolveHold` returns
 * true when it handled the click; false means the caller should prompt.
 */
export function useLockedSampleHold(
  offer: Pick<UnlockOffer, 'walletPending' | 'unlimited'>,
  reloadWallet: () => unknown,
): { hold: LockedSampleHold; resolveHold: () => boolean } {
  const tokens = useTokens();
  const entitlements = useOptionalEntitlements();
  const hold: LockedSampleHold = offer.walletPending
    ? 'wallet-pending'
    : planPayloadUnread(entitlements) && tokens.signedIn
      ? 'plan-pending'
      : entitlements?.meError === true && tokens.signedIn
        ? 'plan-unconfirmed'
        : tokens.signedIn && tokens.errored && !offer.unlimited
          ? 'balance-unread'
          : null;
  const resolveHold = () => {
    if (hold === 'plan-unconfirmed') void entitlements?.refresh?.();
    else if (hold === 'balance-unread') void reloadWallet();
    return hold !== null;
  };
  return { hold, resolveHold };
}
