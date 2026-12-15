import { lazy, Suspense } from 'react';

const ExtensionsCatalogPage = lazy(() => import('./ExtensionsCatalogPage'));

export function ExtensionsCatalogView(props: {
  mode?: 'page' | 'settings';
  onNavigate?: () => void;
}) {
  return (
    <Suspense fallback={null}>
      <ExtensionsCatalogPage {...props} />
    </Suspense>
  );
}
