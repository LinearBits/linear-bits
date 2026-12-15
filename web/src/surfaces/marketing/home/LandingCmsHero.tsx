import { lazy, Suspense } from 'react';
import { useSiteConfig } from '@/platform/config/siteConfigContext';
import { usePublicPage } from '@/surfaces/marketing/pages/usePublicPage';

const PageRenderer = lazy(() =>
  import('@linearbits/shared').then((module) => ({
    default: module.PageRenderer,
  })),
);

/** Renders CMS page blocks configured via site config `homeHeroPageSlug`. */
export function LandingCmsHero() {
  const { config } = useSiteConfig();
  const slug = config.homeHeroPageSlug?.trim() ?? '';
  const { loading, data } = usePublicPage(slug);

  if (!slug || loading) return null;
  const nodes = data?.content?.root ?? [];
  if (!nodes.length) return null;

  return (
    <div className="space-y-3">
      <Suspense fallback={null}>
        <PageRenderer nodes={nodes} mode="view" />
      </Suspense>
    </div>
  );
}
