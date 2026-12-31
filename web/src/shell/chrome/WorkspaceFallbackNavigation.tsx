import { useLearnHeaderDestinations } from '@/shell/learnHeaderDestinations';
import { useNavRegistry } from '@/shell/navRegistryContext';
import { productModeForPathname } from '@/lib/navigation/productMode';
import { useAppPathname, useAppSearch } from '@/lib/navigation/useAppLocation';
import { navigateToAppUrl } from '@/lib/navigation/appRoute';
import {
  BriefcaseIcon,
  FileTextIcon,
  HomeIcon,
  KanbanIcon,
  LayoutGridIcon,
  MoonIcon,
  SearchIcon,
  SunIcon,
} from 'lucide-react';
import { useWorkspaceAppearance } from '@/store/workspace';

const ERP_FALLBACK_LINKS = [
  { id: 'erp-home', label: 'ERP Home', href: '/erp/workspace', icon: HomeIcon },
  { id: 'erp-apps', label: 'All apps', href: '/erp/apps', icon: LayoutGridIcon },
] as const;

const JOBS_FALLBACK_LINKS = [
  { id: 'jobs-home', label: 'Home', href: '/jobs', icon: HomeIcon },
  { id: 'jobs-pipeline', label: 'Pipeline', href: '/jobs/pipeline', icon: KanbanIcon },
  { id: 'jobs-search', label: 'Find jobs', href: '/jobs/search', icon: SearchIcon },
  { id: 'jobs-resumes', label: 'Résumés', href: '/jobs/resumes', icon: FileTextIcon },
  { id: 'jobs-employer', label: 'Hiring', href: '/jobs/employer', icon: BriefcaseIcon },
] as const;

export function WorkspaceThemeAction() {
  const { theme, setTheme } = useWorkspaceAppearance();
  const dark = theme === 'dark';
  const Icon = dark ? SunIcon : MoonIcon;
  return (
    <button
      tabIndex={0}
      type="button"
      className="app-header-drawer__utility"
      onClick={() => setTheme(dark ? 'light' : 'dark')}
    >
      <Icon className="size-4 shrink-0" aria-hidden="true" />
      <span>{dark ? 'Light theme' : 'Dark theme'}</span>
    </button>
  );
}

export function WorkspaceFallbackNavigation({ onNavigate }: { onNavigate?: () => void }) {
  const { primary } = useNavRegistry();
  const headerIds = useLearnHeaderDestinations();
  const pathname = useAppPathname();
  const search = useAppSearch();
  const productMode = productModeForPathname(pathname, search);

  if (productMode !== 'learn') {
    const modeLinks = productMode === 'erp' ? ERP_FALLBACK_LINKS : JOBS_FALLBACK_LINKS;
    const cleanPath = pathname.replace(/\/+$/, '') || '/';
    return (
      <nav
        aria-label={productMode === 'erp' ? 'Linear ERP' : 'Linear Jobs'}
        className="app-workspace-fallback__links"
      >
        {modeLinks.map((item) => {
          const Icon = item.icon;
          const active = cleanPath === item.href;
          return (
            <a
              key={item.id}
              href={item.href}
              className="app-header-drawer__item"
              aria-current={active ? 'page' : undefined}
              data-active={active ? '' : undefined}
              title={item.label}
              onClick={(event) => {
                if (
                  event.button !== 0 ||
                  event.metaKey ||
                  event.ctrlKey ||
                  event.shiftKey ||
                  event.altKey
                ) {
                  return;
                }
                event.preventDefault();
                onNavigate?.();
                navigateToAppUrl(item.href);
              }}
            >
              <Icon className="size-4 shrink-0" aria-hidden="true" />
              <span className="app-header-drawer__item-label">{item.label}</span>
            </a>
          );
        })}
      </nav>
    );
  }

  if (headerIds.size) return null;

  return (
    <nav aria-label="Apps" className="app-workspace-fallback__links">
      {primary
        .flatMap((item) => {
          if (!item.menu?.length) return [item];
          if (!item.href) return item.menu;
          return [item, ...item.menu.filter((sub) => !sub.sameAsParent)];
        })
        .map((item) => {
          const Icon = item.icon;
          const onSelect = () => {
            onNavigate?.();
            item.onSelect();
          };
          const props = {
            className: 'app-header-drawer__item',
            'aria-current': item.active ? ('page' as const) : undefined,
            'data-active': item.active || item.activeArea ? '' : undefined,
            title: item.label,
          };
          const content = (
            <>
              <Icon className="size-4 shrink-0" aria-hidden="true" />
              <span className="app-header-drawer__item-label">{item.label}</span>
            </>
          );
          return item.href ? (
            <a
              key={item.id}
              {...props}
              href={item.href}
              onClick={(event) => {
                if (
                  event.button !== 0 ||
                  event.metaKey ||
                  event.ctrlKey ||
                  event.shiftKey ||
                  event.altKey
                ) {
                  return;
                }
                event.preventDefault();
                onSelect();
              }}
            >
              {content}
            </a>
          ) : (
            <button key={item.id} type="button" tabIndex={0} {...props} onClick={onSelect}>
              {content}
            </button>
          );
        })}
    </nav>
  );
}
