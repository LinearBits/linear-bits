import {
  createStateEntityApi,
  DEFAULT_PLATFORM_CONTEXT,
  moduleApiPrefixes,
  type EntityApi,
  type EntityRecord,
  type NotifyTone,
  type PlatformContext,
  type PlatformEventMap,
  type PlatformEventName,
  type PlatformHost,
  type PlatformModule,
} from '@linearbits/sdk';
import { apiUrl } from '@linearbits/shared/api/request';
import { reportExtensionError, subscribePlatformEvent } from '@/lib/extensions/events';
import { courseStudyApi } from '@/lib/extensions/courseStudyApi';
import { installedPlatformModule, isInstalledPackActive } from '@/lib/extensions/installedPacks';
import { createModuleStateStore } from '@/lib/persistence/moduleState';
import { currentAccountSession, type AccountSession } from '@/lib/session/accountSession';
import { accountScopedFetch } from './accountScopedFetch';
import type { ExtensionViewerAccess } from '@/lib/extensions/access';

/** Snapshot of the learner's active route, item, language, and theme. */
export interface WorkspaceContextSnapshot {
  readonly route: string;
  readonly path: string;
  /** Current URL query string (e.g. `"?item=two-sum"`), or `""` when none. */
  readonly search?: string;
  readonly problemId: string | null;
  readonly lessonId: string | null;
  readonly courseId: string | null;
  readonly language: string;
  readonly theme: 'light' | 'dark';
  readonly canvasMode: string | null;
}

export const DEFAULT_WORKSPACE_CONTEXT: WorkspaceContextSnapshot = Object.freeze({
  route: 'home',
  path: '/',
  search: '',
  problemId: null,
  lessonId: null,
  courseId: null,
  language: 'python',
  theme: 'dark',
  canvasMode: null,
});

/** What the app supplies to every module host; one per render of the shell. */
export interface ExtensionHostServices {
  viewer: ExtensionViewerAccess & { displayName: string | null };
  context?: WorkspaceContextSnapshot;
  getContext?: () => WorkspaceContextSnapshot | undefined;
  navigate: (path: string) => void;
  notify: (message: string, tone: 'info' | 'success' | 'error') => void;
  isFlagEnabled: (key: string) => boolean;
  fetchImpl?: typeof fetch;
  storage?: () => Storage | null;
}

function platformApiPath(path: string): string | null {
  const trimmed = String(path).trim();
  if (!trimmed.startsWith('/api/')) return null;
  const pathname = trimmed.split(/[?#]/)[0] ?? '';
  if (pathname.includes('\\') || /%2e|%2f|%5c/i.test(pathname)) return null;
  // The URL parser drops tabs and newlines, so `.\t.` would resolve as `..`.
  // eslint-disable-next-line no-control-regex -- rejecting control characters is the point
  if (/[\u0000-\u001f\u007f]/.test(pathname)) return null;
  if (pathname.split('/').some((segment) => segment === '.' || segment === '..')) return null;
  return trimmed;
}

/**
 * `host.fetch` is not a general `/api/` proxy: a module reaches its own
 * `/api/ext/<backendApiModule>/` backend and whatever `apiScopes` its manifest
 * declares, because the request carries the viewer's session cookie.
 */
function pathIsInScope(safePath: string, prefixes: readonly string[]): boolean {
  const pathname = safePath.split(/[?#]/)[0] ?? '';
  return prefixes.some((prefix) => pathname.startsWith(prefix) || pathname === prefix.slice(0, -1));
}

function normalizeTone(tone: NotifyTone | undefined): 'info' | 'success' | 'error' {
  if (tone === 'good' || tone === 'success') return 'success';
  if (tone === 'bad' || tone === 'error') return 'error';
  return 'info';
}

/**
 * Native `PlatformHost` for `@linearbits/sdk` modules rendered inside Learn
 * surfaces (Studio drawers, Canvas panels, Settings tabs, Admin ops panels,
 * `/ext/*`, global shortcuts, and headless hooks).
 */
export function toPlatformContext(rawContext?: ExtensionHostServices['context']): PlatformContext {
  return Object.freeze({
    route: rawContext?.route ?? DEFAULT_PLATFORM_CONTEXT.route,
    path: rawContext?.path ?? DEFAULT_PLATFORM_CONTEXT.path,
    search: rawContext?.search ?? DEFAULT_PLATFORM_CONTEXT.search,
    problemId: rawContext?.problemId ?? null,
    lessonId: rawContext?.lessonId ?? null,
    courseId: rawContext?.courseId ?? null,
    language: rawContext?.language ?? DEFAULT_PLATFORM_CONTEXT.language,
    theme: rawContext?.theme ?? DEFAULT_PLATFORM_CONTEXT.theme,
    canvasMode: rawContext?.canvasMode ?? null,
  });
}

export function createPlatformHost(
  services: ExtensionHostServices,
  moduleId: string,
  accountSession: AccountSession = currentAccountSession(),
  /** Overrides the installed manifest's API reach; hosts for non-registry owners and tests pass it. */
  manifest:
    Pick<PlatformModule, 'backendApiModule' | 'apiScopes'> | undefined = installedPlatformModule(
    moduleId,
  ),
): PlatformHost {
  const apiPrefixes = moduleApiPrefixes({
    id: moduleId,
    backendApiModule: manifest?.backendApiModule,
    apiScopes: manifest?.apiScopes,
  });
  let cachedRawContext: ExtensionHostServices['context'] | undefined;
  let cachedContext: PlatformContext | null = null;
  const resolveContext = (): PlatformContext => {
    const rawContext = services.getContext?.() ?? services.context;
    if (cachedContext && rawContext === cachedRawContext) return cachedContext;
    cachedRawContext = rawContext;
    cachedContext = toPlatformContext(rawContext);
    return cachedContext;
  };

  const state = createModuleStateStore(moduleId, {
    accountSession,
    localPrefix: `linear-pad:ext:${moduleId}:`,
    ...(services.storage ? { storage: services.storage } : {}),
    ...(services.fetchImpl ? { fetchImpl: services.fetchImpl } : {}),
    ...(services.storage || services.fetchImpl ? { signedIn: services.viewer.signedIn } : {}),
    onError: (error) => reportExtensionError(moduleId, error),
  });
  const entityApis = new Map<string, EntityApi<EntityRecord>>();

  return Object.freeze({
    moduleId,
    viewer: Object.freeze({
      signedIn: services.viewer.signedIn,
      accountId: services.viewer.signedIn ? accountSession.accountId : null,
      displayName: services.viewer.displayName ?? '',
      staff: services.viewer.staff,
    }),
    workspace: Object.freeze({
      mode: 'personal' as const,
      tenantId: null,
    }),
    get context(): PlatformContext {
      return resolveContext();
    },
    navigate(path: string) {
      services.navigate(String(path));
    },
    notify(message: string, tone?: NotifyTone) {
      services.notify(String(message), normalizeTone(tone));
    },
    can: () => services.viewer.staff,
    isFlagEnabled(key: string) {
      return services.isFlagEnabled(key);
    },
    isModuleActive(id: string) {
      return isInstalledPackActive(String(id), (key) => services.isFlagEnabled(key));
    },
    on<K extends PlatformEventName>(event: K, handler: (payload: PlatformEventMap[K]) => void) {
      return subscribePlatformEvent(event, (payload) => {
        try {
          handler(payload);
        } catch (error) {
          reportExtensionError(moduleId, error);
        }
      });
    },
    fetch(path: string, init?: RequestInit) {
      const safe = platformApiPath(path);
      if (!safe) {
        return Promise.reject(new Error(`host.fetch only reaches /api/… paths, got "${path}"`));
      }
      if (!pathIsInScope(safe, apiPrefixes)) {
        return Promise.reject(
          new Error(
            `host.fetch for module "${moduleId}" only reaches ${apiPrefixes.join(', ')} — got "${path}". Declare apiScopes on the module manifest to reach another /api/ area.`,
          ),
        );
      }
      return accountScopedFetch(accountSession, services.fetchImpl ?? fetch, apiUrl(safe), init);
    },
    callFunction: <T = unknown>(name: string) =>
      Promise.reject<T>(new Error(`ERP function "${name}" requires an active company workspace`)),
    entityApi: <R extends EntityRecord = EntityRecord>(entity: string) => {
      let api = entityApis.get(entity);
      if (!api) {
        api = createStateEntityApi(state, entity);
        entityApis.set(entity, api);
      }
      return api as unknown as EntityApi<R>;
    },
    state,
    courseStudy: courseStudyApi,
  } satisfies PlatformHost);
}
