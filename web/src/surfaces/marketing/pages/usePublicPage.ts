import { useCallback } from 'react';
import { useQuery } from '@tanstack/react-query';
import { getPublicPage, type PageRecord } from '@linearbits/shared/api/usersApi';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';

interface PublicPageFetchState {
  loading: boolean;
  error: boolean;
  data: PageRecord | null;
}

interface PublicPageState extends PublicPageFetchState {
  retry: () => void;
}

/**
 * Fetch a published CMS page. `data` is null while loading, on fetch failure
 * (`error` true), or when no page exists for the slug (`error` false).
 * An empty slug skips the fetch entirely.
 */
export function usePublicPage(slug: string): PublicPageState {
  const runtime = useAppRuntime();
  const pageQuery = useQuery(
    {
      queryKey: ['public-page', slug],
      enabled: Boolean(slug),
      staleTime: 0,
      queryFn: () => getPublicPage(slug),
    },
    runtime.queryClient,
  );
  const refetch = pageQuery.refetch;
  const retry = useCallback(() => {
    void refetch();
  }, [refetch]);

  if (!slug) {
    return { loading: false, error: false, data: null, retry };
  }
  const loading =
    pageQuery.isPending || (pageQuery.isFetching && !pageQuery.data && !pageQuery.isError);
  return {
    loading,
    error: !loading && pageQuery.isError,
    data: !loading && !pageQuery.isError ? (pageQuery.data ?? null) : null,
    retry,
  };
}
