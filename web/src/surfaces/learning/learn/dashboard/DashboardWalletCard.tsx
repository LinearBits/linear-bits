import { useState } from 'react';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { planPayloadUnread } from '@linearbits/shared/billing/helpers';
import { CoinsIcon } from 'lucide-react';
import type { TokenActionKey } from '@/platform/api/tokensApi';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { useWorkspaceNavigation } from '@/store/workspace';
import { useTokens } from '@/hooks/useTokens';
import { useWalletStatus } from '@/surfaces/learning/learn/tokens/useWalletStatus';
import { useStaffAccess } from '@/store/billing/staffAccess';
import { useAuthOptional } from '@/platform/session/authContext';
import {
  forgetAutoUnlockConsent,
  hasAutoUnlockConsent,
} from '@/surfaces/learning/learn/premium/autoUnlock';
import {
  walletDateLabel,
  walletUsageRecap,
} from '@/surfaces/learning/learn/tokens/walletUsageCopy';
import { LearnWidget } from './widgets/LearnWidget';

/** Every learning action the wallet has ever priced, and how the card names it. */
const PRICED_ACTIONS: readonly { action: TokenActionKey; label: string }[] = [
  { action: 'problem_unlock', label: 'Opening a problem' },
  { action: 'code_run', label: 'Running your code' },
  { action: 'dojo_session', label: 'A Recall Dojo' },
  { action: 'debug_trace', label: 'A debug session' },
  { action: 'timed_assessment', label: 'A timed assessment' },
];

/**
 * "Running your code costs 2 tokens." for each action the server actually prices.
 * Migration 270 retired every learning price, so this is empty unless an
 * operator has put one back — and the card only exists while it is not.
 */
function pricedLine(costOf: (action: TokenActionKey) => number | null): string {
  const parts = PRICED_ACTIONS.flatMap(({ action, label }) => {
    const cost = costOf(action);
    if (typeof cost !== 'number' || cost <= 0) return [];
    return [`${label} costs ${cost.toLocaleString('en-US')} ${cost === 1 ? 'token' : 'tokens'}`];
  });
  return parts.length > 0 ? `${parts.join('. ')}.` : '';
}

/**
 * The dashboard wallet for a metered account.
 *
 * Learning actions no longer cost tokens (migration 270), so the card is
 * absent unless the server prices at least one action again. When it does,
 * the copy names only the actions that are actually priced.
 */
export function DashboardWalletCard() {
  const billingEnabled = useFeatureFlag('billing');
  const { enterPricing } = useWorkspaceNavigation();
  const tokens = useTokens();
  const wallet = useWalletStatus();
  const isStaff = useStaffAccess();
  const entitlements = useOptionalEntitlements();
  const planUnconfirmed = entitlements?.meError === true;
  const planStillUnread = planPayloadUnread(entitlements);
  const offerPro = !planUnconfirmed && !planStillUnread;
  const accountId = useAuthOptional()?.profile?.id ?? null;
  // Opening problems without a wall is opt-in on the token wall; this is the
  // way back out of it.
  const [, setAutoOpenTurnedOff] = useState(0);
  const autoOpening = hasAutoUnlockConsent(accountId);

  if (!billingEnabled || tokens.unlimited || isStaff || !tokens.available) return null;
  // A wallet that prices nothing has nothing to teach or sell.
  const priced = pricedLine(tokens.costOf);
  if (!priced) return null;

  const spent = tokens.balance <= 0;
  const cannotBuy = !spent && wallet.level === 'empty';
  const reset = walletDateLabel(tokens.periodEnd);
  const runOut = walletDateLabel(wallet.runOutOn);
  const recap = walletUsageRecap(wallet.usage);
  const stat = spent ? '0 left' : `${tokens.balance.toLocaleString()} left`;
  // The teach line grades with the wallet (see walletLevel.ts): the meter is
  // explained while it is full, forecast while it is draining, and dated once
  // it is gone — and where the period's spending is known, it is named.
  const teach = planUnconfirmed
    ? 'We could not confirm your plan just now, so this balance may not be the whole story.'
    : planStillUnread
      ? 'Checking your plan…'
      : cannotBuy
        ? `${tokens.balance.toLocaleString()} left${reset ? ` until ${reset}` : ''}, which cannot cover the next price. ${priced} Pro uses no tokens.`
        : spent
          ? `Allowance is spent${reset ? ` until ${reset}` : ''}. ${priced} Pro uses no tokens.`
          : wallet.level === 'low' || wallet.level === 'critical'
            ? `${recap ? `This month you ${recap}. ` : ''}${priced} ${tokens.balance.toLocaleString()} left${reset ? ` until ${reset}` : ''}${
                runOut ? ` — at this pace they run out around ${runOut}` : ''
              }. Pro uses no tokens.`
            : `${recap ? `This month you ${recap}. ` : ''}${priced} Pro uses no tokens.`;

  return (
    <LearnWidget
      id="wallet"
      title="Your tokens"
      stat={stat}
      {...(offerPro || autoOpening
        ? {
            action: (
              <>
                {autoOpening ? (
                  <button
                    tabIndex={0}
                    type="button"
                    className="lw-btn"
                    data-weight="ghost"
                    onClick={() => {
                      forgetAutoUnlockConsent(accountId);
                      setAutoOpenTurnedOff((n) => n + 1);
                    }}
                  >
                    Ask before opening problems
                  </button>
                ) : null}
                {offerPro ? (
                  <button
                    tabIndex={0}
                    type="button"
                    className="lw-btn"
                    data-weight="ghost"
                    onClick={enterPricing}
                  >
                    <CoinsIcon aria-hidden />
                    Become Pro
                  </button>
                ) : null}
              </>
            ),
          }
        : {})}
      teach={teach}
      sensitive
    />
  );
}
