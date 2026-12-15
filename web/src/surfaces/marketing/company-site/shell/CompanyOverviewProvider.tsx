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

/** During rolling updates, static server copy can lag the client. Keep live status and CMS overrides. */
function mergeOverview(api: CompanyOverview | null): CompanyOverviewApi {
  const copy = api?.source === 'static' && api.name === COMPANY.name ? null : api;
  const services = api?.services?.length
    ? SERVICES.map((s) => {
        const match = api.services.find((a) => a.id === s.id);
        return match
          ? {
              ...s,
              name: copy ? match.name : s.name,
              tagline: copy ? match.tagline : s.tagline,
              status: match.status,
            }
          : s;
      })
    : SERVICES;
  return {
    name: copy?.name || COMPANY.name,
    tagline: copy?.tagline || COMPANY.tagline,
    mission: copy?.mission || COMPANY.mission,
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
