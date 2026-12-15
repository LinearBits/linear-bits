import { useCallback, useEffect, useState } from 'react';
import { Lock } from 'lucide-react';
import { pagePath, pushAppUrl } from '@/lib/navigation/appRoute';
import { clipboardWriteSupported, writeClipboardText } from '@/platform/clipboard';
import { useToast } from '@/shell/ToastProvider';
import { useWorkspaceNavigation } from '@/store/workspace';

export function useTechCopy(): { copied: boolean; copy: (text: string) => void } {
  const [copied, setCopied] = useState(false);
  const { push: pushToast } = useToast();
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 1600);
    return () => clearTimeout(timer);
  }, [copied]);
  const copy = useCallback(
    (text: string) => {
      if (!clipboardWriteSupported()) {
        pushToast("Couldn't copy — clipboard unavailable.", 'bad');
        return;
      }
      writeClipboardText(text)
        .then(() => setCopied(true))
        .catch(() => {
          pushToast("Couldn't copy to the clipboard.", 'bad');
        });
    },
    [pushToast],
  );
  return { copied, copy };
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
  const openPricing = () => {
    const target = pagePath('pricing');
    if (typeof nav.navigateToAppUrl === 'function') nav.navigateToAppUrl(target);
    else pushAppUrl(target);
  };
  return (
    <div className="tech-pro-gate" role="region" aria-label={title}>
      <div className="tech-pro-gate__copy">
        <span className="tech-pro-gate__badge">
          <Lock className="h-3 w-3" aria-hidden />
          Pro
        </span>
        <p className="text-sm font-semibold text-ink">{title}</p>
        <p className="mt-0.5 text-xs text-ink3">{detail}</p>
      </div>
      <button type="button" className="tech-pro-gate__cta" onClick={openPricing}>
        {signedIn ? 'Upgrade to Pro →' : 'Sign in & unlock Pro →'}
      </button>
    </div>
  );
}
