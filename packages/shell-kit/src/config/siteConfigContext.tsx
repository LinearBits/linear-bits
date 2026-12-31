import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from 'react';
import { serviceApiUrl, type ProductServiceScope } from '@linearbits/shared/api';
import type { SiteAnnouncement, SiteConfig } from '@linearbits/shared/api/usersApi';

export const DEFAULT_SHELL_SITE_ANNOUNCEMENT: Required<SiteAnnouncement> = {
  enabled: false,
  id: '',
  message: '',
  href: '',
  tone: 'info',
  dismissible: true,
};

export const EMPTY_SHELL_SITE_CONFIG: SiteConfig = {
  featureFlags: {},
  homeHeroPageSlug: '',
  maintenance: { enabled: false, message: '' },
  freeAccess: {
    enabled: true,
    guestTasteCount: 24,
    itemIds: [],
    keepStarterProblems: false,
    rules: { difficulties: ['Easy'], guestPreview: true },
  },
  announcement: { ...DEFAULT_SHELL_SITE_ANNOUNCEMENT },
  freeSolutionLanguages: ['python'],
  libraryPins: [],
};

export type SiteConfigContextValue = {
  config: SiteConfig;
  loading: boolean;
  settled: boolean;
  error: string | null;
  fromRemote: boolean;
  configTrusted: boolean;
  refresh: () => Promise<void>;
};

export const SiteConfigContext = createContext<SiteConfigContextValue>({
  config: EMPTY_SHELL_SITE_CONFIG,
  loading: false,
  settled: true,
  error: null,
  fromRemote: false,
  configTrusted: true,
  refresh: async () => {},
});

export function useSiteConfig(): SiteConfigContextValue {
  return useContext(SiteConfigContext);
}

export function normalizeShellSiteAnnouncement(
  partial: SiteAnnouncement | null | undefined,
): Required<SiteAnnouncement> {
  const merged = { ...DEFAULT_SHELL_SITE_ANNOUNCEMENT, ...(partial ?? {}) };
  const tone = merged.tone === 'warning' || merged.tone === 'success' ? merged.tone : 'info';
  return {
    enabled: Boolean(merged.enabled),
    id: typeof merged.id === 'string' ? merged.id : '',
    message: typeof merged.message === 'string' ? merged.message : '',
    href: typeof merged.href === 'string' ? merged.href : '',
    tone,
    dismissible: merged.dismissible !== false,
  };
}

/**
 * Fetches `/api/config/site` from Core Platform on unified/edge builds, or
 * from the product host itself (`scope: 'local'`) on standalone custom domains.
 */
export async function fetchRemoteSiteConfig(
  options: {
    scope?: ProductServiceScope | 'local';
    signal?: AbortSignal;
    fetchImpl?: typeof fetch;
  } = {},
): Promise<Partial<SiteConfig>> {
  const { scope = 'core', signal, fetchImpl = fetch } = options;
  const endpoint =
    scope === 'local' ? '/api/config/site' : serviceApiUrl(scope, '/api/config/site');
  const res = await fetchImpl(endpoint, {
    headers: { Accept: 'application/json' },
    credentials: 'include',
    ...(signal ? { signal } : {}),
  });
  if (!res.ok) {
    throw new Error(`Site config request failed (${res.status})`);
  }
  const parsed = (await res.json()) as Partial<SiteConfig> | null;
  return parsed && typeof parsed === 'object' ? parsed : {};
}

export function StandaloneSiteConfigProvider({
  scope = 'core',
  defaults = EMPTY_SHELL_SITE_CONFIG,
  fetchImpl,
  children,
}: {
  scope?: ProductServiceScope | 'local';
  defaults?: SiteConfig;
  fetchImpl?: typeof fetch;
  children: ReactNode;
}) {
  const [config, setConfig] = useState<SiteConfig>(defaults);
  const [loading, setLoading] = useState(true);
  const [settled, setSettled] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fromRemote, setFromRemote] = useState(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const remote = await fetchRemoteSiteConfig({ scope, fetchImpl });
      setConfig({
        ...defaults,
        ...remote,
        featureFlags: {
          ...(defaults.featureFlags ?? {}),
          ...(remote.featureFlags ?? {}),
        },
        announcement: normalizeShellSiteAnnouncement(remote.announcement ?? defaults.announcement),
      });
      setFromRemote(true);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load site configuration');
    } finally {
      setLoading(false);
      setSettled(true);
    }
  }, [defaults, fetchImpl, scope]);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  const value = useMemo<SiteConfigContextValue>(
    () => ({
      config,
      loading,
      settled,
      error,
      fromRemote,
      configTrusted: !settled || fromRemote,
      refresh,
    }),
    [config, loading, settled, error, fromRemote, refresh],
  );

  return <SiteConfigContext.Provider value={value}>{children}</SiteConfigContext.Provider>;
}
