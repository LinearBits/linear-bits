import type { ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@admin/lib/cn';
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
    <header
      className={cn(
        'admin-module-header flex min-h-12 shrink-0 flex-wrap items-center gap-x-4 gap-y-1.5 border-b border-border-default bg-surface-100 px-4 py-1.5',
        className,
      )}
      style={accent ? { ['--admin-page-accent' as string]: accent } : undefined}
    >
      <div className="admin-module-header__identity flex min-w-0 items-center gap-2.5">
        <span
          aria-hidden="true"
          className="admin-module-header__icon grid size-7 shrink-0 place-items-center rounded-[var(--radius)] border"
        >
          <Icon className="size-3.5" />
        </span>
        <div className="flex min-w-0 items-baseline gap-2.5">
          <h1 className="admin-module-header__title truncate heading-title text-ink">{title}</h1>
          {resolvedInfo ? (
            <InfoButton
              info={{ title, ...resolvedInfo }}
              label={`About ${title}`}
              icon={Icon}
              className="admin-module-header__info size-6 shrink-0 self-center"
            />
          ) : null}
          {subtitle ? (
            <p className="admin-module-header__subtitle min-w-0 truncate text-xs text-foreground-light">
              {subtitle}
            </p>
          ) : null}
        </div>
        {meta ? (
          <div className="admin-module-header__meta flex min-w-0 flex-wrap items-center gap-1.5">
            {meta}
          </div>
        ) : null}
      </div>
      {tabs ? <div className="admin-module-header__tabs min-w-0 max-w-full">{tabs}</div> : null}
      {actions ? (
        <div className="admin-module-header__actions ms-auto inline-flex min-w-0 max-w-full flex-wrap items-center justify-end gap-1 rounded-[var(--radius)] border border-border-default bg-surface-75 p-0.5">
          {actions}
        </div>
      ) : null}
    </header>
  );
}
