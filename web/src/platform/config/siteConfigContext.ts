import { createContext, useContext } from 'react';
import type { SiteConfig } from '@linearbits/shared/api/usersApi';
import { DEFAULT_SITE_CONFIG } from '@/lib/siteConfig';

export type SiteConfigContextValue = {
  config: SiteConfig;
  /**
   * True until the first fetch settles — `!settled`. Background revalidation
   * never flips it.
   */
  loading: boolean;
  /** False until the first fetch has settled (either way). */
  settled: boolean;
  /** Set when the last fetch failed; config may still be defaults or a prior success. */
  error: string | null;
  /** True after at least one successful remote fetch this session. */
  fromRemote: boolean;
  /** False once the config has settled WITHOUT ever reaching the server. */
  configTrusted: boolean;
  refresh: () => Promise<void>;
};

export const SiteConfigContext = createContext<SiteConfigContextValue>({
  config: DEFAULT_SITE_CONFIG,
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
