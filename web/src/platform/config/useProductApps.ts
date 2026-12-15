import { useFeatureGate } from './useSiteConfigFeatures';
import { PRODUCT_APPS } from '@/lib/products/productCatalog';

const CORE_APPS = PRODUCT_APPS.filter((app) => app.id !== 'tech-hub');

export function useProductApps() {
  const gate = useFeatureGate();
  return gate(['tech']) ? PRODUCT_APPS : CORE_APPS;
}
