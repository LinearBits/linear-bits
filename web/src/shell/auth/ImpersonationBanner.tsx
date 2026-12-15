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
      className="ph-no-capture"
      data-analytics-sensitive="true"
      role="alert"
      style={{
        position: 'relative',
        zIndex: 2147483647,
        flex: '0 0 auto',
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 12,
        padding: '8px 16px',
        background: '#f59e0b',
        color: '#1c1917',
        fontSize: 13,
        fontWeight: 600,
        boxShadow: '0 2px 8px rgba(0,0,0,0.25)',
      }}
    >
      <span>
        👁 Viewing as <strong>{who}</strong>
        {impersonatorEmail ? ` (admin: ${impersonatorEmail})` : ''} — read-only
      </span>
      {exitError ? <span>{exitError}</span> : null}
      <button
        type="button"
        disabled={exiting}
        onClick={() => {
          setExiting(true);
          setExitError('');
          // A successful exit reloads the page, so only a failure gets this far.
          void stopImpersonation().then((result) => {
            if (!result.error) return;
            setExiting(false);
            setExitError('Could not exit view-as — try again.');
          });
        }}
        style={{
          padding: '3px 12px',
          borderRadius: 6,
          border: '1px solid rgba(28,25,23,0.4)',
          background: '#1c1917',
          color: '#fafaf9',
          fontSize: 12,
          fontWeight: 700,
          cursor: exiting ? 'default' : 'pointer',
          opacity: exiting ? 0.6 : 1,
        }}
      >
        {exiting ? 'Exiting…' : 'Exit view-as'}
      </button>
    </div>
  );
}
