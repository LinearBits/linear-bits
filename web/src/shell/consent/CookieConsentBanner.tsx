import { useSyncExternalStore } from 'react';
import { legalPageHref } from '@/surfaces/marketing/legal/legalPages';
import { CONSENT_BANNER_BODY, CONSENT_POLICY_LINK_LABEL } from './consentCopy';
import { hasDecided, setConsent, subscribeConsent } from '@/lib/consent/consentStore';
import { jobsPublicSubpath, readCurrentPage } from '@/lib/navigation/appRoute';
import { useAppPathname } from '@/lib/navigation/useAppLocation';

/**
 * Asks once, before anything non-essential can measure the visitor.
 *
 * Google Tag Manager loads under denied Consent Mode defaults before this is
 * answered. Accept grants analytics and advertising storage; Reject keeps that
 * storage denied while privacy-limited cookieless Google pings may continue.
 */
export function CookieConsentBanner() {
  const decided = useSyncExternalStore(subscribeConsent, hasDecided, () => true);
  // The banner is mounted above the workspace provider, so it reads the route
  // from the URL rather than navigation context.
  const pathname = useAppPathname();
  const page = readCurrentPage(pathname);
  const sharedResume = jobsPublicSubpath(pathname)?.startsWith('/r/') === true;
  // The back office is one authenticated operator, not a visitor to be measured:
  // nothing on /admin is tagged, and the fixed banner would sit over the
  // console's bottom panel row until answered. In the ERP it would cover the
  // till's action bar. On a shared résumé, the reader is an external recipient.
  // Storage stays denied while nobody has been asked.
  if (decided || page === 'admin' || page === 'erp' || sharedResume) return null;

  return (
    <div
      role="dialog"
      aria-modal="false"
      aria-label="Cookie preferences"
      className="cookie-consent-shell pointer-events-none fixed inset-x-0 bottom-0 z-[var(--z-overlay,80)] flex justify-center px-3 pb-[max(0.5rem,env(safe-area-inset-bottom))]"
    >
      <div className="pointer-events-auto flex w-full max-w-3xl items-center gap-2.5 rounded-xl border border-edge/80 bg-panel px-2.5 py-1.5 shadow-theme-lg animate-scale-in">
        <p className="min-w-0 flex-1 text-[length:var(--fs-tight)] leading-tight text-ink2">
          <span className="block truncate">{CONSENT_BANNER_BODY}</span>
          <a
            href={legalPageHref('cookies')}
            className="mt-0.5 inline-block font-medium text-ink underline underline-offset-2 transition-colors duration-150 hover:text-accent"
          >
            {CONSENT_POLICY_LINK_LABEL}
          </a>
        </p>
        <div className="flex shrink-0 gap-1.5">
          <button
            tabIndex={0}
            type="button"
            onClick={() => setConsent(false)}
            className="whitespace-nowrap rounded-full border border-edge/80 bg-panel2/60 px-2.5 py-1 text-xs font-medium text-ink2 shadow-theme-xs transition-[color,background-color,border-color,box-shadow,transform] duration-150 hover:border-accent/40 hover:bg-accent/5 hover:text-accent active:scale-95 touch-manipulation"
          >
            Reject
          </button>
          <button
            tabIndex={0}
            type="button"
            onClick={() => setConsent(true)}
            className="whitespace-nowrap rounded-full bg-accent px-2.5 py-1 text-xs font-semibold text-[var(--accent-contrast)] shadow-theme-xs transition-[color,background-color,box-shadow,opacity,transform] duration-150 hover:opacity-90 hover:shadow-theme-sm active:scale-95 touch-manipulation"
          >
            Accept
          </button>
        </div>
      </div>
    </div>
  );
}
