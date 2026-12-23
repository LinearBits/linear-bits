import { lazy, useMemo, useSyncExternalStore, type ComponentType, type ReactNode } from 'react';
import { Route, Routes, useInRouterContext } from 'react-router-dom';
import { LogInIcon } from 'lucide-react';
import { hueForCategory } from '@linearbits/sdk';
import { ModuleScreenScope, type ModuleScreenInfo } from '@linearbits/sdk/ui';
import { pageTitle, useDocumentTitle } from '@/hooks/usePageSeo';
import { createRuntimeToken, type AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import { canAccessExtension } from '@/lib/extensions/access';
import {
  getExtensionModule,
  getExtensionModuleAccess,
  isExtensionEnabled,
  resolveExtensionPage,
  type OwnedPage,
} from '@/lib/extensions/contributions';
import { getAppBasePath, pathnameRest, subscribeAppUrl } from '@/lib/navigation/appRoute';
import { subscribeAppLocation } from '@/lib/navigation/useAppLocation';
import { useAuthOptional } from '@/platform/session/authContext';
import { openAuthDialog } from '@/platform/session/authDialogStore';
import { useSiteConfig } from '@/platform/config/siteConfigContext';
import { ExtensionFrame, useExtensionHostServices } from './ExtensionFrame';
import { ExtensionsCatalogView } from './LazyExtensionsCatalog';

/** URL segment every extension page lives under: `/ext/<pack-id>/...`. */
const EXTENSION_PAGE_SEGMENT = 'ext';

function isExtensionHubPath(pathname: string): boolean {
  return pathnameRest(pathname).replace(/\/+$/g, '') === EXTENSION_PAGE_SEGMENT;
}

export function extensionPageRest(pathname: string): string {
  const rest = pathnameRest(pathname);
  return rest.startsWith(`${EXTENSION_PAGE_SEGMENT}/`)
    ? rest.slice(EXTENSION_PAGE_SEGMENT.length + 1)
    : '';
}

const EXTENSION_PAGE_COMPONENTS_TOKEN = createRuntimeToken<Map<string, ComponentType>>(
  'shell/extensionPageComponents',
);

function pageComponent(runtime: AppRuntime, { page }: OwnedPage): ComponentType {
  const components = runtime.get(EXTENSION_PAGE_COMPONENTS_TOKEN, () => new Map());
  let component = components.get(page.id);
  if (!component) {
    component = lazy(page.load);
    components.set(page.id, component);
  }
  return component;
}

function subscribePathname(listener: () => void): () => void {
  const stopUrl = subscribeAppUrl(listener);
  const stopLocation = subscribeAppLocation(listener);
  return () => {
    stopUrl();
    stopLocation();
  };
}

function SignInRequired({ title }: { title: string }) {
  return (
    <div className="page-status-scroll p-6 text-center">
      <div className="flex max-w-md flex-col items-center gap-3 rounded-3xl border border-edge/80 bg-panel p-6 shadow-theme-md">
        <h1 className="text-xl font-bold tracking-tight text-ink">{title}</h1>
        <p className="text-sm text-ink3">Sign in to open this page.</p>
        <button
          tabIndex={0}
          type="button"
          onClick={() => openAuthDialog()}
          className="inline-flex items-center gap-2 rounded-full bg-accent px-4 py-2 text-sm font-semibold text-[var(--accent-contrast)]"
        >
          <LogInIcon className="h-4 w-4" aria-hidden="true" />
          Sign in
        </button>
      </div>
    </div>
  );
}

/** Renders `/ext` (Extensions Hub) or the extension page that owns `/ext/...`. */
export function ExtensionPageRoute({
  notFound,
  loading = null,
}: {
  notFound: ReactNode;
  /** Shown while the site config has not settled, like a flag-gated core route. */
  loading?: ReactNode;
}) {
  const runtime = useAppRuntime();
  const pathname = useSyncExternalStore(
    subscribePathname,
    () => location.pathname,
    () => '',
  );
  const hub = isExtensionHubPath(pathname);
  const match = hub ? null : resolveExtensionPage(extensionPageRest(pathname));
  const services = useExtensionHostServices();
  const authLoading = useAuthOptional()?.loading ?? false;
  // Like a flag-gated core route: wait for the first config answer instead of
  // judging the module switch on defaults.
  const { settled } = useSiteConfig();
  const inRouter = useInRouterContext();
  const visible = Boolean(match && isExtensionEnabled(match.owner, match.page.flag, services));
  const resolving = Boolean(match) && !settled;
  const routePattern = match ? `${getAppBasePath()}/ext/${match.page.path}` : '';
  const mod = match ? getExtensionModule(match.owner) : undefined;
  const screenInfo = useMemo<ModuleScreenInfo | null>(() => {
    if (!mod || !routePattern) return null;
    return {
      moduleId: mod.id,
      moduleTitle: mod.title,
      category: mod.category,
      icon: mod.icon,
      hue: hueForCategory(mod.category),
      path: routePattern,
      modulePath: `${getAppBasePath()}/ext/${mod.id}`,
    };
  }, [mod, routePattern]);
  useDocumentTitle(
    pageTitle(
      hub || resolving ? 'Extensions' : visible && match ? match.page.title : 'Page not found',
    ),
  );

  if (hub) {
    return (
      <div className="min-h-0 min-w-0 flex-1 overflow-y-auto overscroll-contain">
        <ExtensionsCatalogView mode="page" />
      </div>
    );
  }
  if (resolving) return <>{loading}</>;
  if (!match || !visible) return <>{notFound}</>;
  const moduleAccess = getExtensionModuleAccess(match.owner);
  if (!canAccessExtension([moduleAccess, match.page.access], services.viewer)) {
    const needsSignInOnly =
      !services.viewer.signedIn &&
      (match.page.access === 'signed-in' || (!match.page.access && moduleAccess === 'signed-in'));
    if (needsSignInOnly) {
      return authLoading ? null : <SignInRequired title={match.page.title} />;
    }
    return authLoading ? <>{loading}</> : <>{notFound}</>;
  }
  const Page = pageComponent(runtime, match);
  const content = inRouter ? (
    <Routes>
      <Route path={routePattern} element={<Page />} />
      <Route path={`${routePattern}/*`} element={<Page />} />
      <Route path="*" element={<Page />} />
    </Routes>
  ) : (
    <Page />
  );
  return (
    <ExtensionFrame extensionId={match.owner} label={match.page.title}>
      {screenInfo ? <ModuleScreenScope screen={screenInfo}>{content}</ModuleScreenScope> : content}
    </ExtensionFrame>
  );
}
