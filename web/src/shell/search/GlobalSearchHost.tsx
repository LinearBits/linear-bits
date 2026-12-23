import { Suspense, useEffect, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { useQuery } from '@tanstack/react-query';
import { ErrorBoundary } from '@/shell/ErrorBoundary';
import { queryClient } from '@/platform/api/query/queryClient';
import { useAuthOptional } from '@/platform/session/authContext';
import { useToast } from '@/shell/ToastProvider';
import { prefetchCatalogProvider } from '@/shell/prefetchRouteChunks';
import { productModeForPathname } from '@/lib/navigation/productMode';
import { useAppPathname, useAppSearch } from '@/lib/navigation/useAppLocation';
import { afterRoutePaint } from '@/lib/runtime/afterRoutePaint';
import { lazyOf } from '@/shell/preloadableLazy';
import { loadGlobalSearch, warmGlobalSearch } from './globalSearchChunk';
import { subscribeGlobalSearch } from '@/lib/search/searchEvents';

const GlobalSearchDialog = lazyOf(loadGlobalSearch, (module) => module.GlobalSearchDialog);

/**
 * The dialog chunk failed to load or the dialog threw. Contained here, so ⌘K
 * offline closes search with a note instead of the app-wide boundary replacing
 * the whole page.
 */
function SearchUnavailable({ onClose }: { onClose: () => void }) {
  const { push } = useToast();
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => {
    push("Couldn't open search. Check your connection and try again.", 'bad');
    onCloseRef.current();
  }, [push]);
  return null;
}

export function GlobalSearchHost({
  audienceKey,
  authLoading,
  children,
}: {
  audienceKey?: string;
  authLoading?: boolean;
  children?: ReactNode;
} = {}) {
  const pathname = useAppPathname();
  const appSearch = useAppSearch();
  const productMode = productModeForPathname(pathname, appSearch);
  const auth = useAuthOptional();
  const searchAudience =
    audienceKey ??
    (auth?.userId && !auth.isAnonymous
      ? JSON.stringify([auth.userId, auth.identityEpoch])
      : 'guest');
  const searchAuthLoading = authLoading ?? auth?.loading ?? false;
  const [open, setOpen] = useState(false);
  const [mounted, setMounted] = useState(false);
  const [indexStatus, setIndexStatus] = useState<'warming' | 'ready' | 'failed'>('warming');
  const [warmAttempt, setWarmAttempt] = useState(0);
  const warmOk = useRef(false);
  // Each opening is a fresh try for the dialog boundary; closing is not, so a
  // failed chunk is not re-thrown (and re-reported) just because search closed.
  const openSeq = useRef(0);
  const returnFocus = useRef<HTMLElement | null>(null);
  const wasOpen = useRef(false);
  if (open && !wasOpen.current) openSeq.current += 1;
  wasOpen.current = open;

  useLayoutEffect(() => {
    const rememberOpener = (trigger?: HTMLElement) => {
      if (wasOpen.current) return;
      const opener = trigger ?? document.activeElement;
      returnFocus.current =
        opener instanceof HTMLElement && opener !== document.body ? opener : null;
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented) return;
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        rememberOpener();
        setMounted(true);
        setOpen((value) => !value);
      }
    };
    const unsubscribe = subscribeGlobalSearch((trigger) => {
      rememberOpener(trigger);
      setMounted(true);
      setOpen(true);
    });
    window.addEventListener('keydown', onKey);
    return () => {
      unsubscribe();
      window.removeEventListener('keydown', onKey);
    };
  }, []);

  // ⌘K gives no hover to warm on, so the dialog's chunk comes once the page is idle.
  useEffect(() => afterRoutePaint(warmGlobalSearch), []);

  // Routes the shell never catalog-hydrates (landing, mind maps…) leave
  // the empty boot catalog installed, so the client index would hold no
  // problems or lessons. Warm the catalog chunk on first open. The import
  // stays dynamic: this host loads on every route. Offline (or after a
  // deploy replaced the chunks) the warm just fails — swallow it so a
  // best-effort prefetch does not surface as an unhandled rejection; the dialog
  // still searches whatever catalog is already installed.
  useEffect(() => {
    if (!mounted) return;
    const retry = () => {
      if (!warmOk.current) setWarmAttempt((attempt) => attempt + 1);
    };
    window.addEventListener('online', retry);
    return () => window.removeEventListener('online', retry);
  }, [mounted]);

  // A failed warm stays failed until search opens again or the browser comes
  // back online. A warm that succeeded is not repeated on every toggle.
  const shouldWarmCatalog = mounted && open && !warmOk.current && productMode === 'learn';
  const warmQuery = useQuery<boolean>(
    {
      queryKey: ['catalog-warm', warmAttempt],
      queryFn: async () => {
        try {
          await prefetchCatalogProvider();
          warmOk.current = true;
          return true;
        } catch {
          return false;
        }
      },
      enabled: shouldWarmCatalog,
      staleTime: 0,
      gcTime: 0,
    },
    queryClient,
  );

  useEffect(() => {
    if (!shouldWarmCatalog) return;
    if (warmQuery.data === true) setIndexStatus('ready');
    else if (warmQuery.data === false) setIndexStatus('failed');
    else setIndexStatus('warming');
  }, [shouldWarmCatalog, warmQuery.data]);

  return mounted ? (
    <ErrorBoundary
      label="global-search"
      resetKey={openSeq.current}
      fallback={open ? <SearchUnavailable onClose={() => setOpen(false)} /> : null}
    >
      <Suspense fallback={null}>
        {open ? children : null}
        <GlobalSearchDialog
          open={open}
          returnFocus={returnFocus}
          onClose={() => setOpen(false)}
          audienceKey={searchAudience}
          authLoading={searchAuthLoading}
          indexFailed={productMode === 'learn' && indexStatus === 'failed'}
          indexLoading={productMode === 'learn' && indexStatus === 'warming'}
        />
      </Suspense>
    </ErrorBoundary>
  ) : null;
}
