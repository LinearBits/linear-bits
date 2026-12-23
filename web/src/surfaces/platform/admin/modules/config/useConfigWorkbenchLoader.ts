import { useCallback, useEffect, useRef, useState, type MutableRefObject } from 'react';
import { getAdminSiteConfig, listAdminPages } from '@linearbits/shared/api/adminUsersApi';
import {
  fetchAdminFeatureFlags,
  type AdminFeatureFlagSnapshot,
} from '@admin/modules/flags/featureFlagsApi';
import type { VersionedSiteConfig } from './configWorkbenchModel';

export function useConfigWorkbenchLoader({
  canViewConfig,
  canViewFlags,
  syncFromConfig,
}: {
  canViewConfig: boolean;
  canViewFlags: boolean;
  syncFromConfig: (nextConfig: VersionedSiteConfig) => void;
}): {
  aliveRef: MutableRefObject<boolean>;
  loading: boolean;
  loadError: string;
  flagSnapshot: AdminFeatureFlagSnapshot | null;
  flagLoadError: string;
  flagsLoading: boolean;
  pageSlugs: string[];
  pagesLoading: boolean;
  pagesError: string;
  loadFlags: () => Promise<void>;
  loadPages: () => Promise<void>;
  reloadAll: () => Promise<void>;
} {
  const [flagSnapshot, setFlagSnapshot] = useState<AdminFeatureFlagSnapshot | null>(null);
  const [flagLoadError, setFlagLoadError] = useState('');
  const [flagsLoading, setFlagsLoading] = useState(true);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [pageSlugs, setPageSlugs] = useState<string[]>([]);
  const [pagesLoading, setPagesLoading] = useState(true);
  const [pagesError, setPagesError] = useState('');

  const aliveRef = useRef(true);
  useEffect(() => {
    aliveRef.current = true;
    return () => {
      aliveRef.current = false;
    };
  }, []);

  const loadConfig = useCallback(async () => {
    if (!canViewConfig) {
      setLoadError('Site config needs view access to the Config module.');
      setLoading(false);
      return;
    }
    setLoading(true);
    setLoadError('');
    try {
      const c = await getAdminSiteConfig();
      if (!aliveRef.current) return;
      if (!c) {
        setLoadError('Site config could not be loaded.');
        return;
      }
      syncFromConfig(c);
    } catch (err) {
      if (!aliveRef.current) return;
      setLoadError(err instanceof Error ? err.message : 'Failed to load site config');
    } finally {
      if (aliveRef.current) setLoading(false);
    }
  }, [canViewConfig, syncFromConfig]);

  useEffect(() => {
    void loadConfig();
  }, [loadConfig]);

  const loadFlags = useCallback(async () => {
    if (!canViewFlags) return;
    setFlagsLoading(true);
    setFlagLoadError('');
    try {
      const result = await fetchAdminFeatureFlags();
      if (!aliveRef.current) return;
      if (result.ok) setFlagSnapshot(result.data);
      else setFlagLoadError(result.error || 'Feature flags could not be loaded.');
    } catch (error) {
      if (!aliveRef.current) return;
      setFlagLoadError(
        error instanceof Error ? error.message : 'Feature flags could not be loaded.',
      );
    } finally {
      if (aliveRef.current) setFlagsLoading(false);
    }
  }, [canViewFlags]);

  useEffect(() => {
    void loadFlags();
  }, [loadFlags]);

  const loadPages = useCallback(async () => {
    setPagesLoading(true);
    try {
      const pages = await listAdminPages();
      if (!aliveRef.current) return;
      setPageSlugs(pages.filter((page) => page.published).map((page) => page.slug));
      setPagesError('');
    } catch (err) {
      if (!aliveRef.current) return;
      setPageSlugs([]);
      setPagesError(err instanceof Error ? err.message : 'Page list could not be loaded.');
    } finally {
      if (aliveRef.current) setPagesLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadPages();
  }, [loadPages]);

  const reloadAll = useCallback(async () => {
    await Promise.all([loadConfig(), loadFlags(), loadPages()]);
  }, [loadConfig, loadFlags, loadPages]);

  return {
    aliveRef,
    loading,
    loadError,
    flagSnapshot,
    flagLoadError,
    flagsLoading,
    pageSlugs,
    pagesLoading,
    pagesError,
    loadFlags,
    loadPages,
    reloadAll,
  };
}
