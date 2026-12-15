import { lazy, Suspense, useCallback, useEffect, useMemo, useState } from 'react';
import { pagePath, pushAppUrl, replaceAppUrl, subscribeAppUrl } from '@/lib/navigation/appRoute';
import type { CompanyLoopLevel } from '@/platform/api/companyLoopsApi';
import { usePlanTemplates, type PlanTemplateView } from '../data/planTemplatesApi';
import { useCompanyLoopsController } from './useCompanyLoopsController';

const CompanyLoopPlaybookView = lazy(() =>
  import('./CompanyLoopPlaybookView').then(({ CompanyLoopPlaybookView }) => ({
    default: CompanyLoopPlaybookView,
  })),
);

export interface CompanyLoopRouteState {
  companyId: string;
  level: CompanyLoopLevel;
}

export function readCompanyLoopRoute(): CompanyLoopRouteState | null {
  if (typeof location === 'undefined') return null;
  const params = new URLSearchParams(location.search);
  const rawCompany = (params.get('company') ?? '').trim().toLowerCase();
  if (!rawCompany) return null;
  const rawLevel = (params.get('level') ?? '').trim().toLowerCase();
  const level: CompanyLoopLevel =
    rawLevel === 'mid' || rawLevel === 'senior' ? rawLevel : 'junior';
  return { companyId: rawCompany, level };
}

export function useCompanyLoopRoute(onBeforeOpen: () => void) {
  const [route, setRoute] = useState(readCompanyLoopRoute);

  useEffect(() => {
    const sync = () => setRoute(readCompanyLoopRoute());
    window.addEventListener('popstate', sync);
    const unsub = subscribeAppUrl(sync);
    return () => {
      window.removeEventListener('popstate', sync);
      unsub();
    };
  }, []);

  const buildPlansHref = (companyId: string | null, level: CompanyLoopLevel | null): string => {
    const params = new URLSearchParams(typeof location !== 'undefined' ? location.search : '');
    if (companyId) params.set('company', companyId);
    else params.delete('company');
    if (companyId && level && level !== 'junior') params.set('level', level);
    else if (!params.has('game')) params.delete('level');
    const qs = params.toString();
    return `${pagePath('plans')}${qs ? `?${qs}` : ''}`;
  };

  const openCompanyLoop = useCallback(
    (companyId: string, level?: CompanyLoopLevel) => {
      onBeforeOpen();
      const targetLevel = level ?? 'junior';
      pushAppUrl(buildPlansHref(companyId, targetLevel));
      setRoute({ companyId, level: targetLevel });
    },
    [onBeforeOpen],
  );

  const selectCompany = useCallback(
    (companyId: string) => {
      const targetLevel = route?.level ?? 'junior';
      pushAppUrl(buildPlansHref(companyId, targetLevel));
      setRoute({ companyId, level: targetLevel });
    },
    [route],
  );

  const selectLevel = useCallback(
    (level: CompanyLoopLevel) => {
      if (!route) return;
      replaceAppUrl(buildPlansHref(route.companyId, level));
      setRoute({ companyId: route.companyId, level });
    },
    [route],
  );

  const closeCompanyLoop = useCallback(() => {
    setRoute(null);
    replaceAppUrl(buildPlansHref(null, null));
  }, []);

  const clearRouteOnly = useCallback(() => setRoute(null), []);

  return { route, openCompanyLoop, selectCompany, selectLevel, closeCompanyLoop, clearRouteOnly };
}

export function CompanyLoopRouteHost({
  route,
  creatingTemplate,
  onBack,
  onSelectCompany,
  onSelectLevel,
  onNavigateUrl,
  onUseTemplate,
}: {
  route: CompanyLoopRouteState;
  creatingTemplate: string | null;
  onBack: () => void;
  onSelectCompany: (companyId: string) => void;
  onSelectLevel: (level: CompanyLoopLevel) => void;
  onNavigateUrl?: ((url: string) => boolean | void) | undefined;
  onUseTemplate: (template: PlanTemplateView) => void;
}) {
  const { templates } = usePlanTemplates();
  const controller = useCompanyLoopsController({ enabled: true });
  const companyTemplate = useMemo(
    () =>
      templates.find(
        (t) => t.companyId === route.companyId || t.id === `company-${route.companyId}`,
      ),
    [route.companyId, templates],
  );

  return (
    <Suspense fallback={<p role="status">Loading company interview playbook…</p>}>
      <CompanyLoopPlaybookView
        key={`${controller.viewerScope}:${route.companyId}`}
        companyId={route.companyId}
        initialLevel={route.level}
        controller={controller}
        companyTemplate={companyTemplate}
        creatingTemplate={creatingTemplate}
        onBack={onBack}
        onSelectCompany={onSelectCompany}
        onSelectLevel={onSelectLevel}
        onNavigateUrl={onNavigateUrl}
        onUseTemplate={onUseTemplate}
      />
    </Suspense>
  );
}
