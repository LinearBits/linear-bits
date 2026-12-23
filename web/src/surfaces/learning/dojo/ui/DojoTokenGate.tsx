import { useState, type ReactNode } from 'react';
import { CoinsIcon, SwordsIcon } from 'lucide-react';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { useDojoTokenGate } from '@/surfaces/learning/learn/tokens/useDojoTokenGate';
import {
  TOKEN_ACTION_DOJO_SESSION,
  TOKEN_TARGET_DOJO,
} from '@/surfaces/learning/learn/tokens/tokenActions';
import { TokenUnlockButton } from '@/surfaces/learning/learn/tokens/TokenUnlockButton';
import { useTokens } from '@/hooks/useTokens';
import { planDisplayName } from '@/platform';
import {
  PREMIUM_CONTENT,
  usePremiumFeature,
} from '@/surfaces/learning/learn/premium/premiumFeatures';
import { nextAllowanceOn } from '@/surfaces/learning/learn/premium/unlockOutcome';
import { useLockedAccessPrompt } from '@/surfaces/learning/learn/premium/useLockedAccessPrompt';
import { useStaffAccess } from '@/store/billing/staffAccess';

export function DojoSessionGate({
  gameId,
  title,
  children,
}: {
  gameId: string;
  title: string;
  children: ReactNode;
}) {
  const gate = useDojoTokenGate(gameId);
  const refresh = useOptionalEntitlements()?.refresh;
  const staff = useStaffAccess();
  const [checking, setChecking] = useState(false);
  if (staff) return children;
  if (gate.hold === 'plan') {
    return (
      <div
        className="grid min-h-40 place-items-center gap-2 p-6 text-center text-sm text-ink2"
        role="status"
        data-testid="dojo-plan-unconfirmed"
      >
        <p>We could not confirm your plan just now. Nothing was spent.</p>
        <button
          tabIndex={checking || !refresh ? -1 : 0}
          type="button"
          className="font-semibold text-ink underline disabled:opacity-60"
          disabled={checking || !refresh}
          onClick={() => {
            if (!refresh) return;
            setChecking(true);
            void Promise.resolve(refresh()).finally(() => setChecking(false));
          }}
        >
          {checking ? 'Checking…' : 'Check again'}
        </button>
      </div>
    );
  }
  if (gate.pending) {
    return (
      <div className="grid min-h-40 place-items-center p-6 text-sm text-ink3" role="status">
        Checking Game Dojo access…
      </div>
    );
  }
  if (gate.gated) return <DojoTokenGate gameId={gameId} title={title} />;
  return children;
}

/** What the gate says before a session can start. */
export function dojoSessionLede(opts: {
  errored: boolean;
  cost: number | null;
  balance: number;
  refillOn: string | null;
}): string {
  if (opts.errored) return 'Your token balance could not be read just now. Nothing was spent.';
  if (opts.cost === null) return 'This Game Dojo is not open right now.';
  const price = `${opts.cost} ${opts.cost === 1 ? 'token' : 'tokens'}`;
  if (opts.balance >= opts.cost) {
    return `A session costs ${price} and stays open for the rest of the month. You have ${opts.balance}.`;
  }
  const refill = opts.refillOn
    ? `Your next allowance lands on ${opts.refillOn}.`
    : 'More arrive with your next allowance.';
  if (opts.balance > 0) {
    const left = `${opts.balance} ${opts.balance === 1 ? 'token' : 'tokens'}`;
    return `A session costs ${price} and ${left} left cannot cover it. ${refill}`;
  }
  return `A session costs ${price} and you have ${opts.balance}. ${refill}`;
}

/** Checkout copy from a dojo gate. Names the session price, not a problem unlock. */
export function dojoUpgradeLede(cost: number | null, planLabel: string): string | undefined {
  if (typeof cost !== 'number') return undefined;
  const price = `${cost} ${cost === 1 ? 'token' : 'tokens'}`;
  return `A session costs ${price}, and ${planLabel} stops the counting.`;
}

function DojoTokenGate({ gameId, title }: { gameId: string; title: string }) {
  const tokens = useTokens();
  const { promptLockedAccess } = useLockedAccessPrompt();
  const isStaff = useStaffAccess();
  // Starter is unlimited too, so the quiet line has to name the plan that
  // actually stops the counting for this viewer rather than the word "Pro".
  const planLabel = planDisplayName(usePremiumFeature(PREMIUM_CONTENT).minPlan);
  const cost = tokens.costOf(TOKEN_ACTION_DOJO_SESSION);
  // The server's own date, like every other empty-wallet surface. "The start of
  // next month" was a guess about the period boundary, and the one sentence an
  // out-of-tokens learner reads closely is the one that says when it ends.
  const refillOn = nextAllowanceOn(tokens.periodEnd);
  const upgradeLede = dojoUpgradeLede(cost, planLabel);

  const lede = dojoSessionLede({
    errored: tokens.errored,
    cost,
    balance: tokens.balance,
    refillOn,
  });

  return (
    <div
      data-testid="dojo-token-gate"
      className="flex flex-1 flex-col items-center justify-center gap-3 px-6 py-8 text-center"
    >
      <div className="grid h-14 w-14 place-items-center rounded-3xl border border-edge bg-panel/80 shadow-theme">
        <SwordsIcon className="h-6 w-6 text-accent" />
      </div>
      <div className="max-w-sm">
        <h3 className="text-sm font-semibold text-ink">Open {title}</h3>
        <p className="mt-1 text-[length:var(--fs-xs)] text-ink3">{lede}</p>
      </div>
      {tokens.errored ? (
        <button
          tabIndex={0}
          type="button"
          onClick={() => void tokens.refresh()}
          className="rounded-lg border border-edge px-3 py-1.5 text-sm text-ink"
        >
          Try again
        </button>
      ) : null}
      <TokenUnlockButton
        action={TOKEN_ACTION_DOJO_SESSION}
        targetKind={TOKEN_TARGET_DOJO}
        targetId={gameId}
        label="this Game Dojo"
      />

      {isStaff || tokens.errored ? null : (
        <button
          tabIndex={0}
          type="button"
          onClick={() =>
            promptLockedAccess({
              reason: 'plan',
              feature: title,
              source: 'locked-dojo-tokens',
              ...(upgradeLede ? { lede: upgradeLede } : {}),
            })
          }
          className="inline-flex items-center gap-1.5 rounded-lg border border-edge px-2.5 py-1 text-[length:var(--fs-xs)] font-semibold text-ink2 transition hover:bg-panel2 hover:text-ink"
        >
          <CoinsIcon className="h-3 w-3" aria-hidden />
          {tokens.signedIn ? `Go unlimited with ${planLabel}` : 'Sign in free'}
        </button>
      )}
    </div>
  );
}
