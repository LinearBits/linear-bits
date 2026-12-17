import { useSeoRoute } from '@/hooks/useSeoRoute';
import { breadcrumbNode, webPageNode } from '@/lib/seo';
import { useAuthOptional } from '@/platform/session/authContext';
import { useWorkspaceNavigation } from '@/store/workspace';
import { useAppHeader } from '@/shell/AppHeaderContext';
import { AboutMaker } from './AboutMaker';

export function AboutPage() {
  const auth = useAuthOptional();
  const { goHome, enterBrowse, enterLearn, enterPricing } = useWorkspaceNavigation();
  const signedIn = Boolean(
    auth?.configured && !auth.loading && !auth.authUnavailable && !auth.isAnonymous,
  );
  const openLearn = signedIn ? enterLearn : () => enterBrowse();
  useSeoRoute('about', ({ origin, route }) => [
    webPageNode(origin, {
      path: route.path,
      name: route.title,
      description: route.description,
      breadcrumb: [{ name: 'About', path: route.path }],
    }),
    breadcrumbNode(origin, route.path, [{ name: 'About', path: route.path }]),
  ]);
  useAppHeader({
    title: 'About',
    onBack: goHome,
    backLabel: 'Back to home',
  });

  return (
    <div
      className="flex h-full w-full flex-col overflow-clip bg-studio text-foreground"
      data-surface="about"
    >
      <section
        aria-labelledby="about-page-title"
        aria-label="About LinearBits"
        className="min-h-0 flex-1 overflow-y-auto"
      >
        <h1 id="about-page-title" className="sr-only">
          About LinearBits
        </h1>
        <AboutMaker onOpenLearn={openLearn} onOpenPricing={enterPricing} />
      </section>
    </div>
  );
}
