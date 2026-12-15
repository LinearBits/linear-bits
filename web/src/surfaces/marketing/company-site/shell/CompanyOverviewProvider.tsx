import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import { fetchCompanyOverview, type CompanyOverview } from '@linearbits/shared';
import { COMPANY, SERVICES, type Service } from '@/surfaces/marketing/company-site/data/company';

interface CompanyOverviewApi {
  name: string;
  tagline: string;
  mission: string;
  services: Service[];
}

const CompanyOverviewContext = createContext<CompanyOverviewApi | null>(null);

/** API copy wins per-field over the static default; only fields the API actually sends. */
function mergeOverview(api: CompanyOverview | null): CompanyOverviewApi {
  const services = api?.services?.length
    ? SERVICES.map((s) => {
        const match = api.services.find((a) => a.id === s.id);
        return match
          ? {
              ...s,
              name: match.name,
              tagline: match.tagline,
              status: match.status,
            }
          : s;
      })
    : SERVICES;
  return {
    name: api?.name || COMPANY.name,
    tagline: api?.tagline || COMPANY.tagline,
    mission: api?.mission || COMPANY.mission,
    services,
  };
}

/**
 * Fetches `/api/company/overview` on mount and merges it over the static
 * `data/company.ts` defaults. The static copy is code-owned and always
 * renders instantly; the backend response only overrides fields it sends,
 * so the marketing site works fully offline or if the API is unreachable.
 */
export function CompanyOverviewProvider({ children }: { children: ReactNode }) {
  const [api, setApi] = useState<CompanyOverview | null>(null);

  useEffect(() => {
    let alive = true;
    void fetchCompanyOverview()
      .then((res) => {
        if (alive) setApi(res);
      })
      .catch(() => undefined);
    return () => {
      alive = false;
    };
  }, []);

  const value = useMemo(() => mergeOverview(api), [api]);

  return (
    <CompanyOverviewContext.Provider value={value}>{children}</CompanyOverviewContext.Provider>
  );
}

export function useCompanyOverview(): CompanyOverviewApi {
  const ctx = useContext(CompanyOverviewContext);
  if (!ctx) throw new Error('useCompanyOverview must be used within CompanyOverviewProvider');
  return ctx;
}
