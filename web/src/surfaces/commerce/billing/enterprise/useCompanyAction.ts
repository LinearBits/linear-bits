import { useCallback, useRef, useState } from 'react';
import { useToast } from '@linearbits/design';
import type { PlatformResult } from '@/platform/api/platformClient';
import { refreshCompanyPage } from '@/platform/api/queries/enterpriseQueries';
import { useRefreshOwnAccess } from '../checkout/useRefreshOwnAccess';
import { humanizeThrownError, requestErrorSentence } from '@/shell/auth/humanizeRequestError';

export interface CompanyActionOptions<T> {
  failure: string;
  success?: string | ((data: T | null) => string);
  ownAccess?: boolean;
}

/** Runs one company change at a time: its busy key, its error, and the re-read after it. */
export function useCompanyAction() {
  const { push } = useToast();
  const refreshOwnAccess = useRefreshOwnAccess();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const inFlightRef = useRef(false);

  const run = useCallback(
    async <T>(
      key: string,
      request: () => Promise<PlatformResult<T>>,
      options: CompanyActionOptions<T>,
    ): Promise<boolean> => {
      if (inFlightRef.current) return false;
      inFlightRef.current = true;
      setBusy(key);
      setError(null);
      try {
        const res = await request();
        if (!res.ok) {
          setError(requestErrorSentence(res, options.failure));
          return false;
        }
        await Promise.all([
          refreshCompanyPage(),
          ...(options.ownAccess ? [refreshOwnAccess()] : []),
        ]);
        if (options.success) {
          push(
            typeof options.success === 'string' ? options.success : options.success(res.data),
            'good',
          );
        }
        return true;
      } catch (err) {
        setError(humanizeThrownError(err, options.failure));
        return false;
      } finally {
        inFlightRef.current = false;
        setBusy(null);
      }
    },
    [push, refreshOwnAccess],
  );

  const clearError = useCallback(() => setError(null), []);
  return { run, busy, error, clearError };
}
