import { Suspense, useContext, useMemo, useRef, useSyncExternalStore, type ReactNode } from 'react';
import { PlatformContextProvider, PlatformHostProvider } from '@linearbits/sdk';
import { useExtensionViewerAccess } from '@/hooks/useExtensionViewerAccess';
import { useAppPathname, useAppSearch } from '@/lib/navigation/useAppLocation';
import { useProgrammingLanguage } from '@/store/user-prefs/programmingLanguage';
import {
  WorkspaceAppearanceContext,
  WorkspaceNavigationContext,
} from '@/store/workspace/workspaceContextStore';
import { currentAccountSession, subscribeAccountSession } from '@/lib/session/accountSession';
import { ErrorBoundary } from '@/shell/ErrorBoundary';
import { useToast } from '@/shell/ToastProvider';
import {
  createPlatformHost,
  DEFAULT_WORKSPACE_CONTEXT,
  toPlatformContext,
  type ExtensionHostServices,
  type WorkspaceContextSnapshot,
} from './createPlatformHost';

function useExtensionWorkspaceContext(): WorkspaceContextSnapshot {
  const navigation = useContext(WorkspaceNavigationContext);
  const appearance = useContext(WorkspaceAppearanceContext);
  const path = useAppPathname();
  const search = useAppSearch();
  const [language] = useProgrammingLanguage();

  const route = navigation?.route ?? DEFAULT_WORKSPACE_CONTEXT.route;
  const activeItemId = navigation?.activeItemId ?? null;
  const courseId = navigation?.activeCategoryId ?? navigation?.activeTrackId ?? null;
  const theme = appearance?.theme === 'light' ? 'light' : 'dark';

  const isLessonSurface =
    path.startsWith('/learn/lessons/') ||
    (activeItemId !== null &&
      (activeItemId.includes('-lesson-') || activeItemId.startsWith('lesson-')));
  const lessonId = isLessonSurface ? activeItemId : null;
  const problemId = !isLessonSurface ? activeItemId : null;

  return useMemo<WorkspaceContextSnapshot>(
    () =>
      Object.freeze({
        route,
        path,
        search,
        problemId,
        lessonId,
        courseId,
        language: language || DEFAULT_WORKSPACE_CONTEXT.language,
        theme,
        // The shell has no single canvas mode; the Studio canvas owns it.
        canvasMode: DEFAULT_WORKSPACE_CONTEXT.canvasMode,
      }),
    [courseId, language, lessonId, path, problemId, route, search, theme],
  );
}

function useExtensionHostCoreServices(): Omit<ExtensionHostServices, 'context'> {
  const { viewer, isFlagEnabled } = useExtensionViewerAccess();
  const toast = useToast();
  const navigation = useContext(WorkspaceNavigationContext);
  const navigateToAppUrl = navigation?.navigateToAppUrl;
  const toastPushRef = useRef(toast.push);
  toastPushRef.current = toast.push;

  return useMemo<Omit<ExtensionHostServices, 'context'>>(
    () => ({
      viewer,
      navigate(path) {
        if (navigateToAppUrl) {
          navigateToAppUrl(path);
          return;
        }
        if (!path.startsWith('/') || path.startsWith('//')) return;
        // `/\host` also passes the prefix test and resolves to another origin.
        try {
          if (new URL(path, window.location.href).origin !== window.location.origin) return;
        } catch {
          return;
        }
        window.location.assign(path);
      },
      notify(message, tone) {
        toastPushRef.current(message, tone);
      },
      isFlagEnabled,
    }),
    [isFlagEnabled, navigateToAppUrl, viewer],
  );
}

/** Live app services behind every extension host. */
export function useExtensionHostServices(): ExtensionHostServices {
  const core = useExtensionHostCoreServices();
  const context = useExtensionWorkspaceContext();
  return useMemo<ExtensionHostServices>(() => ({ ...core, context }), [context, core]);
}

/** Provides `usePlatformHost()` and the live platform context to a module subtree. */
function ExtensionScope({ extensionId, children }: { extensionId: string; children?: ReactNode }) {
  const core = useExtensionHostCoreServices();
  const context = useExtensionWorkspaceContext();
  const contextRef = useRef(context);
  contextRef.current = context;
  const platformContext = useMemo(() => toPlatformContext(context), [context]);
  const session = useSyncExternalStore(
    subscribeAccountSession,
    currentAccountSession,
    currentAccountSession,
  );
  const platformHost = useMemo(() => {
    const liveServices: ExtensionHostServices = {
      ...core,
      context: contextRef.current,
      getContext: () => contextRef.current,
    };
    return createPlatformHost(liveServices, extensionId, session);
  }, [core, extensionId, session]);
  return (
    <PlatformHostProvider key={session.departureCount} value={platformHost}>
      <PlatformContextProvider value={platformContext}>{children}</PlatformContextProvider>
    </PlatformHostProvider>
  );
}

function ExtensionFailure({ label }: { label: string }) {
  return (
    <div
      role="alert"
      className="m-4 rounded-2xl border border-edge/80 bg-panel p-4 text-sm leading-relaxed text-ink3"
    >
      <p className="font-semibold text-ink">{label} stopped working.</p>
      <p>The rest of the app is unaffected. Reload the page to try again.</p>
      <button
        tabIndex={0}
        type="button"
        onClick={() => window.location.reload()}
        className="mt-2 inline-flex min-h-8 items-center rounded-md border border-edge bg-panel2 px-3 text-xs font-semibold text-ink hover:border-accent/50"
      >
        Reload page
      </button>
    </div>
  );
}

/**
 * Error boundary, suspense, and host scope around one extension component. A
 * crash here replaces only the extension's own area.
 */
export function ExtensionFrame({
  extensionId,
  label,
  children,
  fallback = null,
}: {
  extensionId: string;
  label: string;
  children?: ReactNode;
  fallback?: ReactNode;
}) {
  return (
    <ErrorBoundary label={`extension:${extensionId}`} fallback={<ExtensionFailure label={label} />}>
      <Suspense fallback={fallback}>
        <ExtensionScope extensionId={extensionId}>{children}</ExtensionScope>
      </Suspense>
    </ErrorBoundary>
  );
}
