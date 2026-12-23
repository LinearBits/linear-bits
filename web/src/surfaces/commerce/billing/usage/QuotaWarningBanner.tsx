import { useState } from 'react';
import { AlertTriangleIcon, SparklesIcon, XIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { countLabel } from '@/lib/utils/plural';
import { useAccountIdentity } from '@/platform/session/useAccountSession';
import { useOptionalPremiumUpgrade } from '@/store/billing/premiumUpgradeContext';
import { useAllAllowances } from './useAllAllowances';

const DISMISS_PREFIX = 'linear-pad:quota-warn-dismissed:';

function scopedKey(identity: string, key: string): string {
  return `${DISMISS_PREFIX}${identity}:${key}`;
}

function isDismissed(identity: string, key: string): boolean {
  if (typeof window === 'undefined') return false;
  try {
    return window.sessionStorage.getItem(scopedKey(identity, key)) === '1';
  } catch {
    return false;
  }
}

function dismissKey(identity: string, key: string): void {
  if (typeof window === 'undefined') return;
  try {
    window.sessionStorage.setItem(scopedKey(identity, key), '1');
  } catch {
    /* ignore disabled storage */
  }
}

/**
 * Proactive >=80% near-cap warning banner shown before a meter hits zero,
 * giving the learner reset timing and a soft upgrade path.
 */
export function QuotaWarningBanner({ className }: { className?: string }) {
  const identity = useAccountIdentity();
  const { isPro, nearCapMeters } = useAllAllowances();
  const upgrade = useOptionalPremiumUpgrade();
  const [, setDismissTick] = useState(0);

  const active = nearCapMeters.filter((m) => !isDismissed(identity, m.key));
  const visible = active[0];
  if (!visible) return null;

  const extraCount = active.length - 1;
  const resetLabel = visible.resetsAt
    ? new Date(visible.resetsAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric' })
    : null;

  return (
    <div
      role="status"
      data-testid="quota-warning-banner"
      data-meter={visible.key}
      className={cn(
        'flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border-warning bg-warnbg px-3.5 py-2.5 text-[length:var(--fs-xs)] text-ink',
        className,
      )}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        <AlertTriangleIcon className="h-4 w-4 shrink-0 text-warn" aria-hidden />
        <p className="min-w-0">
          <strong>{countLabel(visible.remaining, visible.unit)}</strong> left on{' '}
          <strong>{visible.label}</strong> ({visible.percentUsed}% used
          {resetLabel ? ` · resets ${resetLabel}` : ''}
          {extraCount > 0 ? ` · +${extraCount} more near limit` : ''}).
        </p>
      </div>
      <div className="flex flex-wrap items-center gap-2">
        {!isPro && upgrade ? (
          <button
            tabIndex={0}
            type="button"
            onClick={() => upgrade.open({ source: 'quota-warning', planId: 'pro' })}
            className="inline-flex items-center gap-1 rounded-md border border-border-brand bg-primary-solid pointer-coarse:min-h-11 px-2.5 py-1 text-[length:var(--fs-xs)] font-semibold text-primary-solid-foreground hover:bg-primary-solid-hover"
          >
            <SparklesIcon className="h-3 w-3" aria-hidden />
            Upgrade to Pro
          </button>
        ) : null}
        <button
          tabIndex={0}
          type="button"
          aria-label={`Dismiss ${visible.label} warning`}
          onClick={() => {
            for (const meter of active) dismissKey(identity, meter.key);
            setDismissTick((t) => t + 1);
          }}
          className="grid size-8 place-items-center rounded-md p-1 text-ink3 pointer-coarse:size-11 hover:bg-panel hover:text-ink"
        >
          <XIcon className="h-3.5 w-3.5" aria-hidden />
        </button>
      </div>
    </div>
  );
}
