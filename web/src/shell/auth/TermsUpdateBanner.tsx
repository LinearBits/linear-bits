import { useState } from 'react';
import { useSiteConfig } from '@/platform/config/siteConfigContext';
import { legalPageHref } from '@/surfaces/marketing/legal/legalPages';
import {
  acceptTerms,
  currentTermsVersion,
  needsTermsAcceptance,
} from '@/surfaces/marketing/legal/termsAcceptance';
import { useAuth } from '@/platform/session/authContext';

/**
 * Asks a signed-in member to accept the current terms when their recorded
 * version is behind `site_config.legalTerms.version`.
 *
 * Password sign-up records an acceptance with the account; Google and GitHub
 * sign-ins never did, and a terms revision published from the admin Config
 * workbench re-prompted nobody once the onboarding plan step that carried the
 * checkbox was removed. This row is that re-prompt, available on every page.
 *
 * A nudge, not a wall, like {@link ActivationBanner}: nothing here blocks the
 * app. The server stamps the version it reads itself, so a stale config here
 * can at worst ask once more, never record a version the member was not shown.
 */
export function TermsUpdateBanner() {
  const { profile, isAnonymous, impersonating, refreshProfile } = useAuth();
  const { config, settled } = useSiteConfig();
  const [saving, setSaving] = useState(false);
  // Keyed by account + version so a switch to another account (or a newer
  // revision landing mid-session) does not inherit the previous answer.
  const [acceptedKey, setAcceptedKey] = useState<string | null>(null);
  const [errorKey, setErrorKey] = useState<string | null>(null);

  // Never on someone else's behalf: an operator viewing as a member must not
  // be able to accept the member's terms for them.
  if (!settled || impersonating || isAnonymous || !needsTermsAcceptance(profile, config)) {
    return null;
  }
  const key = `${profile?.id ?? ''}\0${currentTermsVersion(config)}`;
  if (acceptedKey === key) return null;

  const accept = async () => {
    setSaving(true);
    setErrorKey(null);
    try {
      const result = await acceptTerms('profile');
      if (!result.ok) {
        setErrorKey(key);
        return;
      }
      setAcceptedKey(key);
      void refreshProfile();
    } catch {
      setErrorKey(key);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      role="status"
      className="flex shrink-0 flex-wrap items-center justify-center gap-x-3 gap-y-1 border-b border-border-default bg-surface-75 px-4 py-1.5 text-xs text-foreground-light"
    >
      <span>Our Terms of Service and Privacy Policy have changed.</span>
      <a
        href={legalPageHref('terms')}
        target="_blank"
        rel="noopener noreferrer"
        className="font-semibold underline underline-offset-2"
      >
        Read the terms
      </a>
      <button
        tabIndex={saving ? -1 : 0}
        type="button"
        disabled={saving}
        onClick={() => void accept()}
        className="font-semibold underline underline-offset-2 disabled:opacity-60"
      >
        {saving ? 'Saving…' : 'I agree'}
      </button>
      {errorKey === key ? (
        <span className="text-bad">Could not record your answer. Try again.</span>
      ) : null}
    </div>
  );
}
