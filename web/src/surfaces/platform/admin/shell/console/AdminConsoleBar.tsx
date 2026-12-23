import type { ReactNode } from 'react';
import { LayoutTemplateIcon, type LucideIcon } from 'lucide-react';
import { AdminTabs, type AdminTabOption } from '@admin/shell/AdminTabs';
import type { AdminInfo } from '@admin/shell/InfoPopover';
import { ModuleHeader } from '@admin/shell/ModuleHeader';
import { useAdminModuleInfo } from '@admin/shell/moduleInfoContext';
import { mergeAdminInfo } from './adminConsoleLayout';
import type { AdminChannelDef, AdminLayoutPreset } from './types';

/**
 * A console module's header: identity, one tab per view when it has more than
 * one, and the module's own page actions. There is nothing to arrange — the
 * views are fixed — so the bar carries no panel or layout controls.
 */
export function AdminConsoleBar({
  tabsId,
  title,
  subtitle,
  icon,
  accent,
  channels,
  views,
  viewId,
  onViewChange,
  compact = false,
  extra,
}: {
  tabsId: string;
  title: string;
  subtitle?: string;
  icon?: LucideIcon;
  accent?: string;
  channels: readonly AdminChannelDef[];
  views: readonly AdminLayoutPreset[];
  viewId: string;
  onViewChange: (id: string) => void;
  compact?: boolean;
  extra?: ReactNode;
}) {
  const HeaderIcon = icon ?? channels[0]?.icon ?? LayoutTemplateIcon;
  const pageAccent = accent ?? channels[0]?.accent ?? 'var(--accent)';
  const moduleInfo = useAdminModuleInfo();
  // With one view there is no tab strip to carry its eye, so the view's help
  // joins the module's own "About" card instead of vanishing.
  const onlyView = views.length === 1 ? views[0] : undefined;
  const singleViewInfo: AdminInfo | undefined = onlyView?.info
    ? moduleInfo
      ? { ...moduleInfo, ...mergeAdminInfo(moduleInfo, onlyView.info) }
      : onlyView.info
    : undefined;
  const viewTabs: readonly AdminTabOption<string>[] = views.map((view) => ({
    id: view.id,
    label: view.label,
    ...(view.info ? { info: view.info } : {}),
  }));

  return (
    <div className="admin-console-bar shrink-0" data-compact={compact ? 'true' : 'false'}>
      <ModuleHeader
        icon={HeaderIcon}
        title={title}
        {...(subtitle ? { subtitle } : {})}
        accent={pageAccent}
        className="admin-console-bar__header"
        {...(singleViewInfo ? { info: singleViewInfo } : {})}
        {...(views.length > 1
          ? {
              tabs: (
                <div className="admin-console-bar__navigation flex min-w-0 items-center">
                  <AdminTabs
                    id={tabsId}
                    label={title + ' views'}
                    tabs={viewTabs}
                    value={viewId}
                    onValueChange={onViewChange}
                    className="min-w-0"
                  />
                </div>
              ),
            }
          : {})}
        {...(extra !== undefined
          ? {
              actions: (
                <div className="admin-console-bar__extra flex min-w-0 max-w-full flex-wrap items-center gap-1.5 sm:justify-end">
                  {extra}
                </div>
              ),
            }
          : {})}
      />
    </div>
  );
}
