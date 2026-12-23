import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { CheckIcon, Share2Icon } from 'lucide-react';
import { copyText } from '@linearbits/shared/browser/clipboard';
import { publicAppUrl } from '@linearbits/shared/api/config';
import { track } from '@/lib/analytics/track';
import type { AnalyticsSurface } from '@/lib/analytics/surfaces';
import { cn } from '@/lib/utils/cn';
import './share-page-button.css';

export type SharePageButtonProps = {
  /** Which product surface hosts the button; the one analytics dimension it carries. */
  surface: AnalyticsSurface;
  /** Headline the share sheet shows. */
  title: string;
  /** One line of context for the share sheet and the X post. */
  text: string;
  /** Path (`/learn/problems/two-sum`) or absolute URL. Defaults to the current page. */
  url?: string;
  /** Visual size; `compact` suits headers, `block` suits action rows. */
  variant?: 'compact' | 'block';
  /** Show direct social sharing choices for public problem pages. */
  showSocialOptions?: boolean;
  className?: string;
  children?: ReactNode;
};

/**
 * Query keys that belong to this visitor's arrival or session, not to the page:
 * a shared link carrying them credits someone else's visit to this visitor's
 * promo, referrer or campaign, or replays a checkout/sign-in return.
 */
const PRIVATE_SHARE_PARAMS = new Set([
  'promo',
  'ref',
  'billing',
  'credits',
  'checkout',
  'session_id',
  'token',
  'next',
  'gclid',
  'fbclid',
  'msclkid',
]);

function shareableSearch(search: string): string {
  const params = new URLSearchParams(search);
  for (const key of [...params.keys()]) {
    const lower = key.toLowerCase();
    if (PRIVATE_SHARE_PARAMS.has(lower) || lower.startsWith('utm_') || lower.startsWith('auth')) {
      params.delete(key);
    }
  }
  const rest = params.toString();
  return rest ? `?${rest}` : '';
}

/**
 * The web share sheet where the browser has one, otherwise the clipboard, and
 * an X intent as the explicit fallback for a browser with neither.
 *
 * Every success reports `share_click` with the channel that actually carried
 * the link, so the funnel can say which of the three the audience uses — and
 * nothing is reported when the sheet is dismissed or the copy fails.
 */
export function SharePageButton({
  surface,
  title,
  text,
  url,
  variant = 'compact',
  showSocialOptions = false,
  className,
  children,
}: SharePageButtonProps) {
  const [state, setState] = useState<'idle' | 'copied' | 'caption_copied' | 'failed'>('idle');
  const [socialMenuOpen, setSocialMenuOpen] = useState(false);
  const menuId = useId();
  const containerRef = useRef<HTMLDivElement>(null);
  const resetTimerRef = useRef<number | null>(null);

  // One reset timer at a time: a second copy inside the window must not be
  // cut short by the first one's timer, and nothing fires after unmount.
  const flash = useCallback((next: 'copied' | 'caption_copied' | 'failed') => {
    if (resetTimerRef.current !== null) window.clearTimeout(resetTimerRef.current);
    setState(next);
    resetTimerRef.current = window.setTimeout(() => {
      resetTimerRef.current = null;
      setState('idle');
    }, 1800);
  }, []);
  useEffect(
    () => () => {
      if (resetTimerRef.current !== null) window.clearTimeout(resetTimerRef.current);
    },
    [],
  );

  // The social menu is a disclosure: a press anywhere outside it closes it.
  useEffect(() => {
    if (!socialMenuOpen) return;
    const onPointerDown = (event: PointerEvent) => {
      if (!containerRef.current?.contains(event.target as Node)) setSocialMenuOpen(false);
    };
    document.addEventListener('pointerdown', onPointerDown);
    return () => document.removeEventListener('pointerdown', onPointerDown);
  }, [socialMenuOpen]);

  const resolveUrl = (): string => {
    const base = publicAppUrl();
    if (url)
      return /^https?:\/\//.test(url) ? url : `${base}${url.startsWith('/') ? '' : '/'}${url}`;
    if (typeof window === 'undefined') return base;
    return `${base}${window.location.pathname}${shareableSearch(window.location.search)}${window.location.hash}`;
  };

  const copy = async (value: string, channel: 'copy' | 'instagram_copy', reportFailure = true) => {
    if (await copyText(value)) {
      track('share_click', { surface, channel });
      flash(channel === 'copy' ? 'copied' : 'caption_copied');
      return true;
    }
    if (reportFailure) flash('failed');
    return false;
  };

  const share = async () => {
    const href = resolveUrl();
    const nav = typeof navigator === 'undefined' ? null : navigator;
    if (nav?.share) {
      try {
        if (!nav.canShare || nav.canShare({ title, text, url: href })) {
          await nav.share({ title, text, url: href });
          track('share_click', { surface, channel: 'native' });
          return;
        }
      } catch (error) {
        // A dismissed sheet is an AbortError and not a share. Any other failure
        // falls through to the clipboard.
        if ((error as { name?: string })?.name === 'AbortError') return;
      }
    }
    if (await copy(href, 'copy', false)) return;
    // No sheet and no clipboard: hand the link to X in a new tab.
    const intent = new URL('https://x.com/intent/post');
    intent.searchParams.set('text', `${text} ${href}`);
    // `noopener` makes window.open return null even when the tab opened, so
    // the opener is cut by hand and null keeps meaning "blocked".
    const opened = window.open(intent.toString(), '_blank');
    if (opened) {
      opened.opener = null;
      track('share_click', { surface, channel: 'x' });
      return;
    }
    flash('failed');
  };

  const label =
    state === 'copied'
      ? 'Link copied'
      : state === 'caption_copied'
        ? 'Caption copied'
        : state === 'failed'
          ? 'Could not share'
          : (children ?? 'Share');

  const button = (
    <button
      type="button"
      className={cn('share-page-button', `share-page-button--${variant}`, className)}
      data-share-state={state}
      onClick={showSocialOptions ? () => setSocialMenuOpen((open) => !open) : () => void share()}
      aria-label={typeof label === 'string' ? label : undefined}
      aria-live="polite"
      tabIndex={0}
      {...(showSocialOptions ? { 'aria-expanded': socialMenuOpen, 'aria-controls': menuId } : {})}
    >
      {state === 'copied' || state === 'caption_copied' ? (
        <CheckIcon aria-hidden="true" className="share-page-button__icon" />
      ) : (
        <Share2Icon aria-hidden="true" className="share-page-button__icon" />
      )}
      <span className="share-page-button__label">{label}</span>
    </button>
  );

  if (!showSocialOptions) return button;

  // Every way out of the menu unmounts the control that held focus; hand it
  // back to the Share button rather than drop it on <body>.
  const closeMenu = () => {
    setSocialMenuOpen(false);
    containerRef.current?.querySelector<HTMLButtonElement>('.share-page-button')?.focus();
  };
  const href = resolveUrl();
  const linkedInIntent = new URL('https://www.linkedin.com/sharing/share-offsite/');
  linkedInIntent.searchParams.set('url', href);
  const facebookIntent = new URL('https://www.facebook.com/sharer/sharer.php');
  facebookIntent.searchParams.set('u', href);

  return (
    <div
      ref={containerRef}
      className="share-page-button__container"
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !socialMenuOpen) return;
        closeMenu();
      }}
    >
      {button}
      {socialMenuOpen ? (
        <div
          id={menuId}
          className="share-page-button__menu"
          role="group"
          aria-label="Share problem"
        >
          {typeof navigator !== 'undefined' && typeof navigator.share === 'function' ? (
            <button
              tabIndex={0}
              type="button"
              onClick={() => {
                closeMenu();
                void share();
              }}
            >
              Share with apps
            </button>
          ) : null}
          <a
            href={linkedInIntent.toString()}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              track('share_click', { surface, channel: 'linkedin' });
              closeMenu();
            }}
          >
            LinkedIn
          </a>
          <a
            href={facebookIntent.toString()}
            target="_blank"
            rel="noopener noreferrer"
            onClick={() => {
              track('share_click', { surface, channel: 'facebook' });
              closeMenu();
            }}
          >
            Facebook
          </a>
          <button
            tabIndex={0}
            type="button"
            onClick={() => {
              closeMenu();
              void copy(`${text}\n\n${href}`, 'instagram_copy');
            }}
          >
            Copy for Instagram
          </button>
          <button
            tabIndex={0}
            type="button"
            onClick={() => {
              closeMenu();
              void copy(href, 'copy');
            }}
          >
            Copy link
          </button>
        </div>
      ) : null}
    </div>
  );
}
