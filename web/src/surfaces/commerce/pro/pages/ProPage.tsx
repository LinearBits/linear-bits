import { useMemo } from 'react';
import { parseProLocation } from '@/lib/billing/proFeatures';
import { useAppPathname } from '@/lib/navigation/useAppLocation';
import { NotFoundPanel } from '@/shell/NotFoundPanel';
import { ProFeaturePage } from './ProFeaturePage';
import { ProHubPage } from './ProHubPage';

export function ProPage() {
  const pathname = useAppPathname();
  const location = useMemo(() => parseProLocation(pathname), [pathname]);
  switch (location.view) {
    case 'hub':
      return <ProHubPage />;
    case 'feature':
      return <ProFeaturePage key={location.feature.id} feature={location.feature} />;
    case 'missing':
      return <NotFoundPanel message="That Pro feature does not exist." />;
  }
}
