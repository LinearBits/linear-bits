import { lazy, useEffect, useSyncExternalStore } from 'react';
import { pagePath } from '@/lib/navigation/appRoute';
import { subscribeAppLocation } from '@/lib/navigation/useAppLocation';

const LandingPage = lazy(() =>
  import('@/surfaces/marketing/home/LandingPage').then((m) => ({ default: m.LandingPage })),
);
const CompanySitePage = lazy(() => import('@/surfaces/marketing/company-site/CompanySitePage'));

/**
 * `/` and `/home`. Both guests and signed-in learners land on the Tech Prep
 * marketing homepage at `/` (with session-aware CTAs to `/learn`); `/home`
 * preserves the classic Memory Room campaign landing.
 */
export function HomeRoute() {
  const [pathname = '/', search = ''] = useSyncExternalStore(
    subscribeAppLocation,
    () => `${window.location.pathname}\0${window.location.search}`,
  ).split('\0');
  const pokerCode = new URLSearchParams(search).get('poker');
  useEffect(() => {
    if (!pokerCode) return;
    const target = new URL(pagePath('interview'), window.location.origin);
    target.searchParams.set('poker', pokerCode);
    window.location.replace(target.toString());
  }, [pokerCode]);
  if (pokerCode) return null;

  const cleanPath = pathname.replace(/\/+$/, '') || '/';
  if (cleanPath === '/home') return <LandingPage />;

  return <CompanySitePage />;
}
