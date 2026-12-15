import { useSeoRoute } from '@/hooks/useSeoRoute';
import type { SeoRouteKey } from '@/lib/seo/routes';

export function WalledSeoHead({ seo }: { seo: SeoRouteKey }) {
  useSeoRoute(seo);
  return null;
}
