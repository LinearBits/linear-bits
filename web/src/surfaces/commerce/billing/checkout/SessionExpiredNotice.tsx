import { Loader2Icon, ShieldAlertIcon } from 'lucide-react';
import { useOptionalEntitlements } from '@linearbits/shared/billing/EntitlementsProvider';
import { cn } from '@/lib/utils/cn';
import { useSessionIntegrity } from './sessionIntegrity';

/**
 * The one surface that says out loud why paid content just locked itself.
 *
 * Premium gates fail closed the moment the entitlement snapshot can no longer be
 * trusted, and without this a paying subscriber sees a generic "upgrade to Pro"
 * pitch for content they already bought. Two different things cause that, and
 * conflating them would be its own lie:
 *
 * - the session was definitively found gone (`sessionExpired`) — sign in again;
 * - the cookie moved to another account (`accountChanged`) — wait for that account's plan;
 * - the snapshot simply outlived its grace window and could not be re-checked
 *   (`!trusted`), which is what an offline learner hits. Nothing about their
 *   subscription changed and the copy must not imply that it did.
 * - `/api/billing/me` failed outright while signed in (`meError`). This one is
 *   invisible to the freshness rules: a cold boot that never got a snapshot
 *   reads as `unknown`, which is still "trusted", so without this branch the
 *   gates fall back to the auth profile. That is right for an ordinary
 *   subscriber but silently downgrades a comped or grandfathered account, whose
 *   plan exists only on the payload that just failed to load.
 *
 * An upgrade CTA here would be a bug, not an upsell.
 */
export function SessionExpiredNotice({ className }: { className?: string }) {
  const { sessionExpired, accountChanged, trusted, revalidating, revalidate } =
    useSessionIntegrity();
  const entitlements = useOptionalEntitlements();
  const meError = !!entitlements?.meError;
  const busy = revalidating;

  if (!sessionExpired && !accountChanged && trusted && !meError) return null;

  return (
    <div
      role="status"
      className={cn(
        'rounded-xl border border-edge bg-panel/80 px-3 py-2 text-[length:var(--fs-xs)]',
        className,
      )}
    >
      <div className="flex items-center gap-1.5 font-semibold text-ink">
        <ShieldAlertIcon className="h-3.5 w-3.5 shrink-0" aria-hidden />
        {sessionExpired
          ? 'Your session expired'
          : accountChanged
            ? 'Your account changed'
            : 'We could not confirm your plan'}
      </div>
      <p className="mt-1 text-ink3">
        {sessionExpired
          ? 'You were signed out while this tab was open, so anything you unlocked is locked again and new progress is not being saved. Sign in again to pick up where you left off.'
          : accountChanged
            ? 'This tab found a different signed-in account. Access is locked while it checks that account’s plan. Reload if it stays locked.'
            : trusted
              ? 'We could not load your plan just now. A subscription you already have stays open. Check again if something still looks locked.'
              : 'This tab has not been able to reach your account for a while, so Pro content is locked until it can. Your subscription has not changed — check again once you are back online.'}
      </p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <button
          tabIndex={busy ? -1 : 0}
          type="button"
          onClick={revalidate}
          disabled={busy}
          className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-2.5 py-1 font-semibold text-[var(--accent-contrast)] disabled:opacity-60"
        >
          {busy ? <Loader2Icon className="h-3 w-3 animate-spin" aria-hidden /> : null}
          {busy ? 'Checking…' : 'Check again'}
        </button>
        <button
          tabIndex={0}
          type="button"
          onClick={() => window.location.reload()}
          className="inline-flex items-center gap-1.5 rounded-lg border border-edge px-2.5 py-1 font-semibold text-ink3"
        >
          {sessionExpired ? 'Reload and sign in' : accountChanged ? 'Reload account' : 'Reload'}
        </button>
      </div>
    </div>
  );
}
