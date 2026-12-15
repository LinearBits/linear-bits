import { createContext, useContext, useMemo, type ReactNode } from 'react';
import { useAuthOptional } from '@/platform/session/authContext';

interface SessionApi {
  loading: boolean;
  /** A real, non-anonymous member is signed in (the host app's session). */
  signedIn: boolean;
  /** Deep-link into the product on this origin. */
  appUrl: (path?: string) => string;
  /** Linear Jobs (`/jobs`). */
  jobUrl: (path?: string) => string;
  /** Linear ERP (`/erp`). Nullable so callers keep a contact-form fallback. */
  erpUrl: (path?: string) => string | null;
}

const SessionContext = createContext<SessionApi | null>(null);

function withSlash(path: string): string {
  return path.startsWith('/') || path.startsWith('?') || path.startsWith('#') ? path : `/${path}`;
}

/** Learn and every other product share this deployment, so links stay on this origin. */
function joinAppUrl(path?: string): string {
  const base = typeof location === 'undefined' ? '' : location.origin;
  return path ? `${base}${withSlash(path)}` : base || '/';
}

/** The old standalone Job hub (`/hub…`) is the `/jobs` surface here. */
function joinJobUrl(path?: string): string {
  const rest = (path ?? '').replace(/^\/?hub(?=$|[/?#])/, '');
  return joinAppUrl(`/jobs${rest ? withSlash(rest) : ''}`);
}

function joinErpUrl(path?: string): string | null {
  return joinAppUrl(`/erp${path ? withSlash(path) : ''}`);
}

export function SessionProvider({ children }: { children: ReactNode }) {
  const auth = useAuthOptional();
  const loading = Boolean(auth?.loading);
  const signedIn = Boolean(auth && !auth.isAnonymous && (auth.profile || auth.userId));

  const value = useMemo<SessionApi>(
    () => ({
      loading,
      signedIn,
      appUrl: joinAppUrl,
      jobUrl: joinJobUrl,
      erpUrl: joinErpUrl,
    }),
    [loading, signedIn],
  );

  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

export function useSession(): SessionApi {
  const ctx = useContext(SessionContext);
  if (!ctx) throw new Error('useSession must be used within SessionProvider');
  return ctx;
}
