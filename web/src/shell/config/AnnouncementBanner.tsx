import { useCallback, useState } from 'react';
import { AlertTriangleIcon, CheckCircle2Icon, InfoIcon, XIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import type { SiteAnnouncementTone } from '@/lib/siteConfig';
import { readStorageText, writeStorageText } from '@/store/persistence/storage';
import { STORAGE_KEYS } from '@/store/storageKeys';
import { useOptionalWorkspaceNavigation } from '@/store/workspace/useWorkspace';
import { useSiteAnnouncement } from '@/platform/config/useSiteConfigFeatures';

const TONE_BAR: Record<SiteAnnouncementTone, string> = {
  info: 'border-accent bg-accentbg text-accent',
  warning: 'border-warn bg-warnbg text-warn',
  success: 'border-good bg-goodbg text-good',
};

const TONE_DISMISS: Record<SiteAnnouncementTone, string> = {
  info: 'hover:bg-accent hover:text-accent-contrast',
  warning: 'hover:bg-warn hover:text-warn-foreground',
  success: 'hover:bg-good hover:text-good-foreground',
};

const TONE_ICON: Record<SiteAnnouncementTone, typeof InfoIcon> = {
  info: InfoIcon,
  warning: AlertTriangleIcon,
  success: CheckCircle2Icon,
};

function readDismissedId(): string {
  return readStorageText(STORAGE_KEYS.ANNOUNCEMENT_DISMISSED, '') ?? '';
}

type HrefKind = 'internal' | 'external' | 'unsafe';

/**
 * Same-origin paths the server answers itself (API, assets, downloads, any
 * file), as in the service worker's navigation rule. The SPA would render its
 * 404 for them.
 */
const SERVER_PATH = /^\/(?:api|assets|downloads)(?:\/|$)|\.[a-z0-9]+$/i;

/**
 * Where the operator's link goes, judged from the parsed URL rather than a
 * string prefix: `//evil.example` and `https://linearbits.com.evil.example`
 * resolve to another origin and open in a new tab; a `javascript:` or other
 * non-web scheme renders no link at all.
 */
function classifyHref(href: string): HrefKind {
  if (typeof window === 'undefined') return 'unsafe';
  let url: URL;
  try {
    url = new URL(href, window.location.href);
  } catch {
    return 'unsafe';
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return 'unsafe';
  return url.origin === window.location.origin ? 'internal' : 'external';
}

/**
 * The operator's one line to every learner — a launch, a planned outage, a
 * price change — from `GET /api/config/site`. It sits in the status rail
 * beside the maintenance notice and borrows its shape, tinted by tone from
 * the theme tokens. Dismissal is remembered per announcement id on this
 * device, so the next announcement is seen again. The admin console has its
 * own chrome and never shows it.
 */
export function AnnouncementBanner() {
  const announcement = useSiteAnnouncement();
  const navigation = useOptionalWorkspaceNavigation();
  const [dismissedId, setDismissedId] = useState(readDismissedId);

  const dismiss = useCallback(() => {
    writeStorageText(STORAGE_KEYS.ANNOUNCEMENT_DISMISSED, announcement.id);
    setDismissedId(announcement.id);
  }, [announcement.id]);

  const message = announcement.message.trim();
  if (!announcement.enabled || !message) return null;
  if (navigation?.route === 'admin') return null;
  if (announcement.dismissible && dismissedId === announcement.id) return null;

  const Icon = TONE_ICON[announcement.tone];
  const rawHref = announcement.href.trim();
  const hrefKind = rawHref ? classifyHref(rawHref) : 'unsafe';
  const href = hrefKind === 'unsafe' ? '' : rawHref;
  const external = hrefKind === 'external';
  const navigateToAppUrl = navigation?.navigateToAppUrl;

  return (
    <div
      role="status"
      data-announcement-id={announcement.id}
      data-tone={announcement.tone}
      className={cn(
        'flex shrink-0 items-center justify-center gap-2 border-b px-4 py-1 text-center text-sm',
        TONE_BAR[announcement.tone],
      )}
    >
      <Icon className="h-4 w-4 shrink-0" aria-hidden />
      <span>{message}</span>
      {href ? (
        <a
          href={href}
          {...(external ? { target: '_blank', rel: 'noreferrer' } : {})}
          // An in-app destination stays in the SPA; a plain link reloaded the whole app.
          onClick={(event) => {
            if (external || !navigateToAppUrl) return;
            const modified = event.metaKey || event.ctrlKey || event.shiftKey || event.altKey;
            if (event.button !== 0 || modified) return;
            const url = new URL(href, window.location.href);
            if (SERVER_PATH.test(url.pathname)) return;
            event.preventDefault();
            navigateToAppUrl(`${url.pathname}${url.search}${url.hash}`);
          }}
          className="shrink-0 rounded-full border border-current px-2 py-0.5 text-xs font-semibold text-current underline-offset-2 transition hover:underline"
        >
          Learn more
        </a>
      ) : null}
      {announcement.dismissible ? (
        <button
          tabIndex={0}
          type="button"
          onClick={dismiss}
          aria-label="Dismiss announcement"
          className={cn(
            'grid h-6 w-6 shrink-0 place-items-center rounded-full text-current opacity-65 transition hover:opacity-100',
            TONE_DISMISS[announcement.tone],
          )}
        >
          <XIcon className="h-3.5 w-3.5" aria-hidden />
        </button>
      ) : null}
    </div>
  );
}
