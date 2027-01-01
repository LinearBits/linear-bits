import { useCallback, useRef, useState, type MouseEvent } from 'react';
import { CloudOffIcon, XIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { navigateToAppUrl, pagePath } from '@/lib/navigation/appRoute';
import { openAuthDialog } from '@/platform/session/authDialogStore';
import {
  dismissGuestSaveNotice,
  formatPendingSummary,
  getPendingGuestCounts,
  isGuestSaveNoticeDismissed,
} from '@/store/guestPersistence';

const PRICING_PATH = pagePath('pricing');

const PRIMARY_BTN_CLASS =
  'inline-flex h-8 items-center justify-center rounded-lg bg-accent px-3 text-[length:var(--fs-xs,12px)] font-semibold text-[var(--accent-contrast)] shadow-theme-xs transition-[opacity,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] hover:opacity-90 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 focus-visible:ring-offset-2 focus-visible:ring-offset-panel touch-manipulation pointer-coarse:h-11';

const SECONDARY_LINK_CLASS =
  'inline-flex items-center rounded-sm text-[length:var(--fs-xs,12px)] font-medium text-ink3 underline-offset-4 transition-colors duration-150 hover:text-ink hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 pointer-coarse:min-h-11 pointer-coarse:px-1';

const CLOSE_BTN_CLASS =
  'h-6 w-6 shrink-0 place-items-center rounded-md text-ink3 transition-[color,background-color,transform] duration-150 ease-[cubic-bezier(0.23,1,0.32,1)] hover:bg-panel2 hover:text-ink active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent/50 pointer-coarse:h-11 pointer-coarse:w-11';

function normalizeFeature(feature: string): string {
  return feature.trim().replace(/^Your\b/, 'your');
}

function formatDescription(feature?: string, pending?: string): string {
  const scope = feature ? normalizeFeature(feature) : null;
  if (scope && pending) {
    return `Work in ${scope} stays in this browser (${pending}). Syncing across devices requires Pro.`;
  }
  if (scope) {
    return `Work in ${scope} stays in this browser. Syncing across devices requires Pro.`;
  }
  if (pending) {
    const capitalized = pending.charAt(0).toUpperCase() + pending.slice(1);
    return `${capitalized} saved in this browser. Syncing across devices requires Pro.`;
  }
  return 'Your work stays in this browser. Syncing across devices requires Pro.';
}

function openPricing(event: MouseEvent<HTMLAnchorElement>): void {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
    return;
  }
  event.preventDefault();
  navigateToAppUrl(PRICING_PATH);
}

export function LocalSaveNotice({
  feature,
  className,
  dismissible = true,
  floating = false,
  floatingClassName,
  mobileCompact = false,
}: {
  feature?: string;
  className?: string;
  dismissible?: boolean;
  /** Dock the notice to the bottom-right of the viewport as a closeable toast. */
  floating?: boolean;
  /**
   * Replaces the default `bottom-4` anchor. The collaboration board passes a
   * calc that clears the mode dock and the pin tray.
   */
  floatingClassName?: string;
  mobileCompact?: boolean;
}) {
  // The stored dismissal is keyed by how much guest data was pending when it was
  // made, so it has to be re-read: latching it in state at mount kept the notice
  // hidden for the rest of the session no matter how much unsaved work piled up.
  const [, bumpDismissal] = useState(0);
  const signInRef = useRef<HTMLButtonElement>(null);
  const dismissed = isGuestSaveNoticeDismissed();
  const counts = getPendingGuestCounts();
  const pending = formatPendingSummary(counts);
  const description = formatDescription(feature, pending);
  const compactBar = floating && mobileCompact;

  const handleDismiss = useCallback(() => {
    dismissGuestSaveNotice();
    bumpDismissal((n) => n + 1);
  }, []);

  const handleSignIn = useCallback((event: MouseEvent<HTMLButtonElement>) => {
    const anchor = event.currentTarget === signInRef.current ? signInRef : undefined;
    openAuthDialog({
      ...(anchor ? { anchorRef: anchor } : {}),
      source: 'local-save-notice',
      tab: 'signup',
    });
  }, []);

  if (dismissed) return null;

  return (
    <div
      className={cn(
        'local-save-notice',
        floating
          ? cn(
              'pointer-events-none fixed end-4 z-[var(--z-chrome,40)] w-[min(21.5rem,calc(100vw-2rem))]',
              floatingClassName ?? 'bottom-[var(--toast-stack-offset,var(--notice-bottom,1rem))]',
            )
          : 'px-4 py-3 sm:px-6',
        className,
      )}
    >
      <div
        role="status"
        className={cn(
          'pointer-events-auto relative rounded-xl border border-edge bg-panel text-ink',
          floating ? 'shadow-theme-lg' : 'w-full shadow-theme-sm',
          compactBar
            ? 'flex items-center gap-2 px-2.5 py-2 sm:block sm:p-3.5'
            : floating
              ? 'p-3.5'
              : 'px-3.5 py-3 sm:px-4',
        )}
      >
        <div
          className={cn(
            'min-w-0 flex-1',
            compactBar
              ? 'flex items-center gap-2 sm:items-start sm:gap-3'
              : floating
                ? 'flex items-start gap-3'
                : 'flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-3.5',
          )}
        >
          <div
            className={cn(
              'flex min-w-0 flex-1',
              compactBar
                ? 'items-center gap-2 sm:items-start sm:gap-3'
                : floating
                  ? 'items-start gap-3'
                  : 'items-start gap-3 sm:items-center',
            )}
          >
            <div
              className={cn(
                'grid shrink-0 place-items-center text-warn',
                compactBar
                  ? 'h-4 w-4 sm:mt-0.5 sm:h-7 sm:w-7 sm:rounded-lg sm:bg-warn/10'
                  : floating
                    ? 'mt-0.5 h-7 w-7 rounded-lg bg-warn/10'
                    : 'mt-0.5 h-8 w-8 rounded-lg bg-warn/10 sm:mt-0',
              )}
              aria-hidden
            >
              <CloudOffIcon className="h-3.5 w-3.5 sm:h-4 sm:w-4" strokeWidth={1.9} />
            </div>

            <div className="min-w-0 flex-1">
              <div className="flex items-start justify-between gap-2">
                <p
                  className={cn(
                    'font-semibold leading-5 tracking-[-0.01em] text-ink',
                    !floating && dismissible && 'pe-7 sm:pe-0',
                    compactBar
                      ? 'truncate text-xs sm:text-[length:var(--fs-sm,13px)]'
                      : 'text-[length:var(--fs-sm,13px)]',
                  )}
                >
                  {compactBar ? (
                    <>
                      <span className="sm:hidden">Saved locally</span>
                      <span className="hidden sm:inline">Saved on this device</span>
                    </>
                  ) : (
                    'Saved on this device'
                  )}
                </p>

                {dismissible && floating ? (
                  <button
                    tabIndex={0}
                    type="button"
                    onClick={handleDismiss}
                    aria-label="Close notice"
                    className={cn(
                      '-me-1 -mt-0.5',
                      CLOSE_BTN_CLASS,
                      compactBar ? 'hidden sm:grid' : 'grid',
                    )}
                  >
                    <XIcon className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />
                  </button>
                ) : null}
              </div>

              <p
                className={cn(
                  'mt-0.5 text-xs leading-[1.45] text-ink2',
                  compactBar && 'hidden sm:block',
                )}
              >
                {description}
              </p>

              {floating ? (
                <div
                  className={cn('mt-3 items-center gap-3', compactBar ? 'hidden sm:flex' : 'flex')}
                >
                  <button
                    tabIndex={0}
                    ref={signInRef}
                    type="button"
                    onClick={handleSignIn}
                    className={PRIMARY_BTN_CLASS}
                  >
                    Sign in free
                  </button>
                  <a href={PRICING_PATH} onClick={openPricing} className={SECONDARY_LINK_CLASS}>
                    See Pro
                  </a>
                </div>
              ) : null}
            </div>
          </div>

          {!floating ? (
            <div className="flex shrink-0 flex-wrap items-center gap-3 ps-11 sm:ps-2">
              <button
                tabIndex={0}
                ref={signInRef}
                type="button"
                onClick={handleSignIn}
                className={PRIMARY_BTN_CLASS}
              >
                Sign in free
              </button>
              <a href={PRICING_PATH} onClick={openPricing} className={SECONDARY_LINK_CLASS}>
                See Pro
              </a>
              {dismissible ? (
                <button
                  tabIndex={0}
                  type="button"
                  onClick={handleDismiss}
                  aria-label="Close notice"
                  className={cn(
                    'absolute end-2.5 top-2.5 grid sm:static sm:-me-1',
                    CLOSE_BTN_CLASS,
                  )}
                >
                  <XIcon className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />
                </button>
              ) : null}
            </div>
          ) : null}
        </div>

        {compactBar ? (
          <div className="flex shrink-0 items-center gap-1 sm:hidden">
            <button
              tabIndex={0}
              type="button"
              onClick={handleSignIn}
              className={cn(PRIMARY_BTN_CLASS, 'h-7 px-2.5 focus-visible:ring-offset-0')}
            >
              Sign in
            </button>
            {dismissible ? (
              <button
                tabIndex={0}
                type="button"
                onClick={handleDismiss}
                aria-label="Close notice"
                className={cn('grid', CLOSE_BTN_CLASS)}
              >
                <XIcon className="h-3.5 w-3.5" strokeWidth={1.75} aria-hidden />
              </button>
            ) : null}
          </div>
        ) : null}
      </div>
    </div>
  );
}
