import { lazy, Suspense } from 'react';
import { FileTextIcon, LayoutGridIcon, MicIcon, PlusIcon, TagIcon } from 'lucide-react';
import { useJobsAccess } from '@/hooks/useJobsAccess';
import type { ActiveProductMode } from '@/lib/navigation/productMode';
import { useAppPathname } from '@/lib/navigation/useAppLocation';
import { useWorkspaceNavigation } from '@/store/workspace';
import { HeaderFocusTimer } from './HeaderFocusTimer';
import { HeaderQuickButton, type HeaderQuickAction } from './HeaderQuickButton';

const HeaderStartMenu = lazy(() =>
  import('./HeaderStartMenu').then((m) => ({ default: m.HeaderStartMenu })),
);

type QuickLink = Omit<HeaderQuickAction, 'onSelect' | 'href'> & { href: string };

const JOBS_LINKS: readonly QuickLink[] = [
  {
    id: 'track-job',
    label: 'Track a job',
    icon: PlusIcon,
    href: '/jobs/pipeline?add=1',
    rank: 'primary',
  },
  { id: 'resumes', label: 'Résumés', icon: FileTextIcon, href: '/jobs/resumes' },
  {
    id: 'mock-interview',
    label: 'Mock interview',
    icon: MicIcon,
    href: '/jobs/pipeline/interviews/mock',
  },
];

/** Members get "New" and shortcuts from the ERP itself, which knows their permissions. */
const ERP_GUEST_LINKS: readonly QuickLink[] = [
  { id: 'erp-features', label: 'Features', icon: LayoutGridIcon, href: '/erp/features' },
  { id: 'erp-pricing', label: 'Pricing', icon: TagIcon, href: '/erp/pricing' },
];

function QuickLinks({ links }: { links: readonly QuickLink[] }) {
  const pathname = useAppPathname().replace(/\/+$/, '');
  const { navigateToAppUrl } = useWorkspaceNavigation();
  return links
    .filter(({ href }) => href.split('?', 1)[0] !== pathname)
    .map((link) => (
      <HeaderQuickButton
        key={link.id}
        action={{ ...link, onSelect: () => navigateToAppUrl(link.href) }}
      />
    ));
}

/**
 * The middle of the header on pages that carry the workspace rail. The rail
 * holds the destinations, so this holds what to do next in the current app.
 */
export function HeaderQuickActions({
  mode,
  signedIn,
}: {
  mode: ActiveProductMode;
  signedIn: boolean;
}) {
  const jobsOpen = useJobsAccess();
  return (
    <div className="app-header-quick" data-mode={mode} role="group" aria-label="Quick actions">
      {mode === 'learn' ? (
        <Suspense fallback={null}>
          <HeaderStartMenu />
        </Suspense>
      ) : null}
      {mode === 'jobs' && jobsOpen ? <QuickLinks links={JOBS_LINKS} /> : null}
      {mode === 'erp' && !signedIn ? <QuickLinks links={ERP_GUEST_LINKS} /> : null}
      {mode === 'learn' ? null : <HeaderFocusTimer />}
    </div>
  );
}
