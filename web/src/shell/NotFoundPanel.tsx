import { useEffect } from 'react';
import { ArrowLeftIcon, SearchIcon } from 'lucide-react';
import { SpotIllustration } from '@linearbits/design/ui/feedback';
import { useFeatureFlag } from '@/platform/config/useSiteConfigFeatures';
import { usePageSeo } from '@/hooks/usePageSeo';
import { useWorkspaceNavigation } from '@/store/workspace';
import { openGlobalSearch } from '@/lib/search/searchEvents';
import { shortcutHint } from '@/lib/utils/keyboard';

/**
 * Shared "page not found" panel — used by the global 404 route and by unknown
 * CMS slugs, so every missing page reads the same instead of diverging styles.
 */
export function NotFoundPanel({ message = 'This page does not exist.' }: { message?: string }) {
  const { goHome } = useWorkspaceNavigation();
  const searchEnabled = useFeatureFlag('global_search');
  const attemptedPath =
    typeof window !== 'undefined' && window.location.pathname && window.location.pathname !== '/'
      ? window.location.pathname
      : null;
  const canGoBack = typeof window !== 'undefined' && window.history.length > 1;
  usePageSeo({ title: 'Page not found · LinearBits', robots: 'noindex,nofollow' });
  useEffect(() => {
    // A SPA soft 404 still answers HTTP 200, so meta is the only signal left.
    // The inherited site-root canonical and Open Graph URL told crawlers and
    // link unfurlers this URL *is* the home page.
    document.head.querySelector('link[rel="canonical"]')?.remove();
    document.head.querySelector('meta[property="og:url"]')?.remove();
  }, []);
  return (
    <div className="page-status-scroll p-4 text-center" role="status">
      <div className="flex w-full min-w-0 max-w-md flex-col items-center gap-3 rounded-2xl border border-edge/80 bg-[var(--surface-glass,var(--panel))] p-5 shadow-theme-md [-webkit-backdrop-filter:blur(16px)] backdrop-blur-md sm:p-6 animate-scale-in">
        <SpotIllustration name="not-found" size="lg" />
        <div className="w-full min-w-0 space-y-1">
          <h1 className="text-lg font-bold tracking-tight text-ink sm:text-xl">Page not found</h1>
          <p className="text-xs leading-relaxed text-ink3">{message}</p>
          {attemptedPath ? (
            <p className="pt-0.5">
              <code className="inline-block max-w-full truncate rounded-lg border border-edge/70 bg-panel2/60 px-2 py-0.5 font-mono text-xs text-ink2">
                {attemptedPath}
              </code>
            </p>
          ) : null}
        </div>
        <div className="inline-flex flex-wrap items-center justify-center gap-1 rounded-xl border border-edge/70 bg-panel2/50 p-1">
          <button
            tabIndex={0}
            type="button"
            onClick={goHome}
            className="inline-flex min-h-9 items-center justify-center rounded-lg bg-accent px-3.5 py-1.5 text-xs font-semibold text-[var(--accent-contrast)] shadow-theme-sm transition-all duration-150 hover:opacity-90 active:scale-95 touch-manipulation"
          >
            Back to home
          </button>
          {canGoBack ? (
            <button
              tabIndex={0}
              type="button"
              onClick={() => window.history.back()}
              className="inline-flex min-h-9 items-center justify-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium text-ink2 transition-colors hover:bg-panel hover:text-ink touch-manipulation"
            >
              <ArrowLeftIcon className="h-3.5 w-3.5" aria-hidden="true" />
              Go back
            </button>
          ) : null}
          {searchEnabled ? (
            <button
              tabIndex={0}
              type="button"
              onClick={openGlobalSearch}
              className="inline-flex min-h-9 items-center justify-center gap-1 rounded-lg px-3 py-1.5 text-xs font-medium text-ink2 transition-colors hover:bg-panel hover:text-ink touch-manipulation"
            >
              <SearchIcon className="h-3.5 w-3.5 text-accent/80" aria-hidden="true" />
              <span>Search</span>
              <kbd className="rounded border border-edge/80 bg-panel px-1 py-0.5 font-mono text-[length:var(--fs-2xs)] font-semibold text-ink3">
                {shortcutHint('K')}
              </kbd>
            </button>
          ) : null}
        </div>
      </div>
    </div>
  );
}
