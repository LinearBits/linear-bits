import { useCallback, useEffect, useState } from 'react';
import { getPublicPage, type PageRecord } from '@linearbits/shared/api/usersApi';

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
  const [requestKey, setRequestKey] = useState(0);
  const [state, setState] = useState<PublicPageFetchState>({
    loading: Boolean(slug),
    error: false,
    data: null,
  });
  const retry = useCallback(() => setRequestKey((current) => current + 1), []);

  useEffect(() => {
    if (!slug) {
      setState({ loading: false, error: false, data: null });
      return;
    }
    let alive = true;
    setState({ loading: true, error: false, data: null });
    getPublicPage(slug).then(
      (data) => {
        if (alive) setState({ loading: false, error: false, data });
      },
      () => {
        if (alive) setState({ loading: false, error: true, data: null });
      },
    );
    return () => {
      alive = false;
    };
  }, [requestKey, slug]);

  return { ...state, retry };
}
