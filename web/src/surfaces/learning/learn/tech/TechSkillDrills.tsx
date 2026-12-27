import { useCallback } from 'react';
import { LockIcon } from 'lucide-react';
import { track } from '@/lib/analytics/track';
import { useCopyFeedback } from '@/hooks/useCopyFeedback';
import { pagePath, pushAppUrl } from '@/lib/navigation/appRoute';
import { clipboardWriteSupported } from '@/platform/clipboard';
import { useToast } from '@/shell/ToastProvider';
import { useOptionalPremiumUpgrade } from '@/store/billing/premiumUpgradeContext';
import { useWorkspaceNavigation } from '@/store/workspace';
import type { TechPrepController } from './useTechPrepController';

export function useTechCopy(): { copied: boolean; copy: (text: string) => Promise<boolean> } {
  const { copied, copy: copyWithFeedback } = useCopyFeedback(1600);
  const { push: pushToast } = useToast();
  const copy = useCallback(
    async (text: string) => {
      if (!clipboardWriteSupported()) {
        pushToast("Couldn't copy — clipboard unavailable.", 'bad');
        return false;
      }
      const ok = await copyWithFeedback(text);
      if (!ok) pushToast("Couldn't copy to the clipboard.", 'bad');
      return ok;
    },
    [copyWithFeedback, pushToast],
  );
  return { copied, copy };
}

/** Holds the place of a Pro drill while the plan is unknown: no lock, no upsell. */
export function TechPlanPending({ controller }: { controller: TechPrepController }) {
  return (
    <p role="status" className="mt-3 text-xs text-ink3">
      {controller.planCheckFailed ? "Couldn't confirm your plan. " : 'Checking your plan…'}
      {controller.planCheckFailed ? (
        <button
          tabIndex={0}
          type="button"
          className="font-semibold text-accent hover:underline"
          onClick={() => void controller.recheckPlan()}
        >
          Try again
        </button>
      ) : null}
    </p>
  );
}

export function TechProUpgradeBanner({
  title,
  detail,
  signedIn,
}: {
  title: string;
  detail: string;
  signedIn: boolean;
}) {
  const nav = useWorkspaceNavigation();
  const upgrade = useOptionalPremiumUpgrade();
  const openUpgrade = () => {
    track('paywall_view', { feature: 'company_loops', reason: signedIn ? 'plan' : 'sign-in' });
    if (upgrade) {
      upgrade.open({ source: 'tech-prep-drills', planId: 'pro', featureLabel: title });
      return;
    }
    const target = pagePath('pricing');
    if (typeof nav.navigateToAppUrl === 'function') nav.navigateToAppUrl(target);
    else pushAppUrl(target);
  };
  return (
    <div className="tech-pro-gate" role="region" aria-label={title}>
      <div className="tech-pro-gate__copy">
        <span className="tech-pro-gate__badge">
          <LockIcon className="h-3 w-3" aria-hidden />
          Pro
        </span>
        <p className="text-sm font-semibold text-ink">{title}</p>
        <p className="mt-0.5 text-xs text-ink3">{detail}</p>
      </div>
      <button tabIndex={0} type="button" className="tech-pro-gate__cta" onClick={openUpgrade}>
        {signedIn ? 'Upgrade to Pro →' : 'Sign in & unlock Pro →'}
      </button>
    </div>
  );
}
