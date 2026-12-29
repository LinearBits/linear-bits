import { useEffect, useRef } from 'react';
import { getLiveCatalog } from '@/content/catalogStore';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import type { Item } from '@/content/types';
import { getAppBasePath, parsePageFromPathname } from '@/lib/navigation/appRoute';
import type { AppPage } from '@/lib/navigation/routeDefs';
import { useSiteConfig } from '@/platform/config/siteConfigContext';
import { prefetchLearningHubCanvas } from '@/shell/prefetchFrameChunks';
import {
  prefetchLearnDashboard,
  prefetchPlansSurface,
  prefetchStudioGallery,
  prefetchWorkspaceRoute,
} from '@/shell/prefetchRouteChunks';
import { prefetchErpRoute } from './prefetchLearnChunks';
import { prefetchJobsRoute } from './jobsChunks';
import { preloadRoute, ROUTES, routeFeatureAvailability } from './routes';

/** A pointer crossing a menu passes over links it never means to open. */
const HOVER_INTENT_MS = 60;

const HUB_PAGES: Record<string, () => Promise<unknown>> = {
  learn: prefetchLearnDashboard,
  plans: prefetchPlansSurface,
  workspace: prefetchStudioGallery,
};

function pageLink(target: EventTarget | null): HTMLAnchorElement | null {
  if (!(target instanceof Element)) return null;
  const link = target.closest<HTMLAnchorElement>('a[href]');
  if (!link || link.origin !== window.location.origin || link.target === '_blank') return null;
  if (link.pathname === window.location.pathname) return null;
  return link.pathname.startsWith(getAppBasePath()) ? link : null;
}

/** Studio's warm-up code is not part of the boot, so it loads with the first hover. */
async function warmStudioItem(item: Item) {
  const studio = await import('@/surfaces/learning/panels/prefetchStudioSurfaces');
  studio.prefetchStudioHoverItem(item);
}

async function warmPage(link: HTMLAnchorElement, page: AppPage, runtime: AppRuntime) {
  if (page === 'jobs') return prefetchJobsRoute(link.pathname);
  if (page === 'erp') return prefetchErpRoute(link.pathname);
  const hubPage = HUB_PAGES[page];
  if (hubPage) {
    prefetchWorkspaceRoute();
    const itemId = new URLSearchParams(link.search).get('item');
    const item = itemId ? getLiveCatalog(runtime).getItem(itemId) : undefined;
    return Promise.all([
      prefetchLearningHubCanvas(),
      itemId ? undefined : hubPage(),
      item && !item.locked ? warmStudioItem(item) : undefined,
    ]);
  }
  return preloadRoute(page);
}

/**
 * Fetch a page's code when a link to it is hovered, focused or pressed, so the
 * click that follows paints the page instead of its skeleton. One listener for
 * every link, wherever it is drawn. A page whose flag is off is left alone.
 */
export function useWarmLinks(): void {
  const runtime = useAppRuntime();
  const siteConfig = useSiteConfig();
  const configRef = useRef(siteConfig);
  configRef.current = siteConfig;
  useEffect(() => {
    const connection = (navigator as Navigator & { connection?: { saveData?: boolean } })
      .connection;
    if (connection?.saveData) return;
    let timer = 0;
    const warm = (link: HTMLAnchorElement) => {
      const page = parsePageFromPathname(link.pathname);
      if (!page) return;
      const { config, settled, configTrusted } = configRef.current;
      const available = routeFeatureAvailability(ROUTES[page], config, settled, configTrusted);
      if (available === 'available') void warmPage(link, page, runtime).catch(() => undefined);
    };
    const onHover = (event: Event) => {
      window.clearTimeout(timer);
      const link = pageLink(event.target);
      if (link) timer = window.setTimeout(() => warm(link), HOVER_INTENT_MS);
    };
    const onIntent = (event: Event) => {
      const link = pageLink(event.target);
      if (link) warm(link);
    };
    const options = { passive: true, capture: true } as const;
    document.addEventListener('pointerover', onHover, options);
    document.addEventListener('focusin', onIntent, options);
    document.addEventListener('pointerdown', onIntent, options);
    return () => {
      window.clearTimeout(timer);
      document.removeEventListener('pointerover', onHover, options);
      document.removeEventListener('focusin', onIntent, options);
      document.removeEventListener('pointerdown', onIntent, options);
    };
  }, [runtime]);
}

export function WarmLinks() {
  useWarmLinks();
  return null;
}
