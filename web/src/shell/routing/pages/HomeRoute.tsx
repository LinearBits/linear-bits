import { lazy, useEffect } from 'react';
import { pagePath } from '@/lib/navigation/appRoute';
import { useAppSearch } from '@/lib/navigation/useAppLocation';

const LandingPage = lazy(() =>
  import('@/surfaces/marketing/home/LandingPage').then((m) => ({ default: m.LandingPage })),
);

export function HomeRoute() {
  const search = useAppSearch();
  const pokerCode = new URLSearchParams(search).get('poker');
  useEffect(() => {
    if (!pokerCode) return;
    const target = new URL(pagePath('interview'), window.location.origin);
    target.searchParams.set('poker', pokerCode);
    window.location.replace(target.toString());
  }, [pokerCode]);
  return pokerCode ? null : <LandingPage />;
}
