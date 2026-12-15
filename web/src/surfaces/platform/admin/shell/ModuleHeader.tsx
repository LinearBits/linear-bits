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
        'admin-module-header flex min-h-10 shrink-0 flex-wrap items-center gap-x-4 gap-y-1.5 border-b border-[color:color-mix(in_srgb,var(--border)_80%,transparent)] bg-[color:color-mix(in_srgb,var(--surface)_70%,transparent)] px-3 py-1',
        className,
      )}
      style={accent ? { ['--admin-page-accent' as string]: accent } : undefined}
    >
      <div className="admin-module-header__identity flex min-w-0 items-center gap-2">
        <span
          aria-hidden="true"
          className="admin-module-header__icon grid size-7 shrink-0 place-items-center rounded-lg border"
        >
          <Icon className="size-3.5" />
        </span>
        <div className="flex min-w-0 items-baseline gap-2">
          <h1 className="admin-module-header__title truncate text-sm font-bold leading-tight text-ink">
            {title}
          </h1>
          {resolvedInfo ? (
            <InfoButton
              info={{ title, ...resolvedInfo }}
              label={`About ${title}`}
              icon={Icon}
              className="admin-module-header__info size-6 shrink-0 self-center"
            />
          ) : null}
          {subtitle ? (
            <p className="admin-module-header__subtitle min-w-0 truncate text-xs text-ink3">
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
        <div className="admin-module-header__actions ms-auto inline-flex min-w-0 max-w-full flex-wrap items-center justify-end gap-1 rounded-lg border border-edge/65 bg-panel2/45 p-0.5">
          {actions}
        </div>
      ) : null}
    </header>
  );
}
