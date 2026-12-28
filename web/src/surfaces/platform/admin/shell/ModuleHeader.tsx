import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { WorkspacePageHeader } from '@linearbits/design/ui/WorkspacePageHeader';
import { cn } from '@linearbits/shared/ui/cn';
import { InfoButton, type AdminInfo } from '@admin/shell/InfoPopover';
import { useAdminModuleInfo } from '@admin/shell/moduleInfoContext';

export function ModuleHeader({
  icon: Icon,
  title,
  subtitle,
  accent,
  meta,
  tabs,
  actions,
  info,
  className,
}: {
  icon: LucideIcon;
  title: string;
  subtitle?: string | undefined;
  /** Module accent; tints the icon tile only. */
  accent?: string;
  /** Small status beside the title — a count, a sync chip. */
  meta?: ReactNode;
  /** View switcher, usually an `AdminTabs`. */
  tabs?: ReactNode;
  actions?: ReactNode;
  /**
   * The module's "about" card behind an eye button beside the title. Defaults
   * to the registry's description of the mounted module; `false` hides it.
   */
  info?: AdminInfo | false;
  className?: string;
}) {
  const moduleInfo = useAdminModuleInfo();
  const resolvedInfo = info === false ? null : (info ?? moduleInfo);
  return (
    <WorkspacePageHeader
      className={cn('admin-module-header', className)}
      icon={<Icon />}
      accent={accent}
      title={title}
      titleAccessory={
        resolvedInfo ? (
          <InfoButton
            info={{ title, ...resolvedInfo }}
            label={`About ${title}`}
            icon={Icon}
            className="size-6 shrink-0 self-center pointer-coarse:size-11"
          />
        ) : null
      }
      subtitle={subtitle}
      meta={meta}
      tabs={tabs}
      actions={actions}
    />
  );
}
