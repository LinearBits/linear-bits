import { type ReactNode } from 'react';
import { LayoutGridIcon } from 'lucide-react';
import {
  PopoverMenuPanel,
  popoverMenuItemClass,
  usePopoverMenu,
} from '@linearbits/design/ui/popoverMenu';
import { cn } from '@linearbits/shared/ui/cn';
import { useAppCatalog, type AppCatalogEntry } from '../config/appCatalog';
import { useFeatureGate } from '../config/useSiteConfigFeatures';

export interface AppLauncherMenuProps {
  readonly currentApp?: string;
  readonly apps?: readonly AppCatalogEntry[];
  readonly onOpen?: ((href: string) => void) | undefined;
  readonly className?: string;
  readonly icon?: ReactNode;
}

export function AppLauncherMenu({
  currentApp,
  apps: providedApps,
  onOpen,
  className,
  icon,
}: AppLauncherMenuProps) {
  const discoveredApps = useAppCatalog();
  const gate = useFeatureGate(true);
  const menu = usePopoverMenu({ align: 'right', width: 256 });

  const visibleApps = (providedApps ?? discoveredApps).filter(
    (app) => !app.featureFlag || gate([app.featureFlag]),
  );

  return (
    <div className={cn('relative inline-flex', className)}>
      <button
        ref={menu.anchorRef}
        type="button"
        onClick={menu.toggle}
        aria-haspopup="menu"
        aria-expanded={menu.open}
        aria-controls={menu.panelId}
        aria-label="Switch LinearBits app"
        className="app-header__icon-btn shrink-0"
      >
        {icon ?? <LayoutGridIcon className="h-4 w-4" aria-hidden="true" />}
      </button>
      <PopoverMenuPanel menu={menu} role="menu" className="p-1.5">
        <div className="px-2 py-1 text-2xs font-semibold uppercase tracking-wide text-ink3">
          LinearBits Apps
        </div>
        {visibleApps.map((app) => {
          const active = currentApp === app.id;
          return (
            <a
              key={app.id}
              role="menuitem"
              href={app.href}
              aria-current={active ? 'page' : undefined}
              onClick={(event) => {
                menu.close();
                if (
                  onOpen &&
                  !event.metaKey &&
                  !event.ctrlKey &&
                  !event.shiftKey &&
                  !event.altKey
                ) {
                  event.preventDefault();
                  onOpen(app.href);
                }
              }}
              className={cn(popoverMenuItemClass(active), active && 'font-semibold')}
            >
              <div className="flex flex-col text-start">
                <span className="text-sm text-ink">{app.name}</span>
                {app.description ? (
                  <span className="text-xs text-ink3">{app.description}</span>
                ) : null}
              </div>
            </a>
          );
        })}
      </PopoverMenuPanel>
    </div>
  );
}
