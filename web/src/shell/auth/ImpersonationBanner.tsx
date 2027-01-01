import { useState } from 'react';
import { useAuth } from '@/platform/session/authContext';

/**
 * Top banner shown while an admin is viewing the app as another user.
 * Impersonated sessions are read-only server-side; this makes that state
 * obvious and offers a one-click exit back to the admin's own session.
 *
 * Rendered as the first row of the app shell's flex column rather than as a fixed
 * overlay: fixed positioning parked it on top of the header, hiding nav and the
 * account menu — the very controls an admin needs while viewing as someone else.
 */
export function ImpersonationBanner() {
  const { impersonating, impersonatorEmail, profile, stopImpersonation } = useAuth();
  const [exiting, setExiting] = useState(false);
  const [exitError, setExitError] = useState('');
  if (!impersonating) return null;

  const who = profile?.email || profile?.display_name || 'this user';

  return (
    <div
      className="ph-no-capture relative z-[calc(var(--z-chrome,40)+1)] flex shrink-0 flex-wrap items-center justify-center gap-x-3 gap-y-1 border-b border-border-warning bg-warnbg px-4 py-1.5 text-xs font-medium text-warn"
      data-analytics-sensitive="true"
      role="alert"
    >
      <span>
        <span aria-hidden="true">👁 </span>
        Viewing as <strong className="font-semibold text-ink">{who}</strong>
        {impersonatorEmail ? ` (admin: ${impersonatorEmail})` : ''} — read-only
      </span>
      {exitError ? <span className="text-bad">{exitError}</span> : null}
      <button
        tabIndex={exiting ? -1 : 0}
        type="button"
        disabled={exiting}
        onClick={() => {
          setExiting(true);
          setExitError('');
          // A successful exit reloads the page, so only a failure gets this far.
          const failed = () => {
            setExiting(false);
            setExitError('Could not exit view-as — try again.');
          };
          void stopImpersonation().then((result) => {
            if (result.error) failed();
          }, failed);
        }}
        className="rounded-md border border-border-warning bg-surface-100 px-2.5 py-0.5 text-xs font-semibold text-ink transition-colors hover:bg-surface-200 disabled:cursor-default disabled:opacity-60"
      >
        {exiting ? 'Exiting…' : 'Exit view-as'}
      </button>
    </div>
  );
}
