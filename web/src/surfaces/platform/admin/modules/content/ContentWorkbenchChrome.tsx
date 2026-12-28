import { Suspense, type ReactNode } from 'react';
import { PenLineIcon, type LucideIcon } from 'lucide-react';
import { consoleChrome } from '@admin/shell/console';
import { AdminTabs, type AdminTabOption } from '@admin/shell/AdminTabs';
import { InfoButton, type AdminInfo } from '@admin/shell/InfoPopover';
import { LoadingLine } from '@admin/shell/forms/adminFormUi';
import { cn } from '@linearbits/shared/ui/cn';

export function DeferredPanel({ children }: { children: ReactNode }) {
  return (
    <Suspense
      fallback={
        <div className="flex h-full min-h-24 items-center justify-center">
          <LoadingLine>Loading panel…</LoadingLine>
        </div>
      }
    >
      {children}
    </Suspense>
  );
}

export function WorkspacePanel({
  id,
  title,
  info,
  icon: Icon,
  children,
  className,
  bodyClassName,
}: {
  id: string;
  title: string;
  /** What the panel is for, behind the eye beside its title. */
  info: AdminInfo;
  icon: LucideIcon;
  children: ReactNode;
  className?: string;
  bodyClassName?: string;
}) {
  return (
    <section
      aria-labelledby={`${id}-title`}
      className={cn(
        'flex min-h-0 min-w-0 flex-col overflow-hidden rounded-lg border border-edge bg-panel',
        className,
      )}
    >
      <header className="flex min-w-0 items-center gap-2 border-b border-edge px-3 py-1.5">
        <Icon className="h-4 w-4 shrink-0 text-accent" aria-hidden="true" />
        <h2 id={`${id}-title`} className="min-w-0 truncate text-sm font-semibold text-ink">
          {title}
        </h2>
        <InfoButton info={{ title, ...info }} label={`About ${title}`} icon={Icon} />
      </header>
      <div className={cn('min-h-0 flex-1 overflow-auto p-3', bodyClassName)}>{children}</div>
    </section>
  );
}

/**
 * A titled workspace with its own sub-tabs. Each sub-panel mounts on first visit
 * and then stays mounted (hidden), so switching back keeps unsaved work. What
 * each sub-tab is for sits behind the tab strip's eye button.
 */
export function TabbedWorkspace<T extends string>({
  id,
  title,
  label,
  tabs,
  value,
  onValueChange,
  visited,
  render,
}: {
  id: string;
  title: string;
  label: string;
  tabs: readonly AdminTabOption<T>[];
  value: T;
  onValueChange: (value: T) => void;
  /** Sub-tab ids that have been opened at least once. */
  visited: (tab: T) => boolean;
  render: (tab: T) => ReactNode;
}) {
  return (
    <div className="flex h-full min-h-0 flex-col overflow-hidden rounded-lg border border-edge bg-panel">
      <div className="flex shrink-0 flex-col gap-2 border-b border-edge px-3 py-2 lg:flex-row lg:items-center lg:justify-between">
        <h2 className="min-w-0 truncate text-sm font-semibold text-ink">{title}</h2>
        <AdminTabs id={id} label={label} tabs={tabs} value={value} onValueChange={onValueChange} />
      </div>
      <div className="min-h-0 flex-1 overflow-auto p-3">
        {tabs.map((tab) => (
          <section
            key={tab.id}
            id={`${id}-panel-${tab.id}`}
            role="tabpanel"
            aria-labelledby={`${id}-tab-${tab.id}`}
            hidden={value !== tab.id}
          >
            {visited(tab.id) ? render(tab.id) : null}
          </section>
        ))}
      </div>
    </div>
  );
}

export function AuthoringTips() {
  return (
    <div className="space-y-1.5 text-xs text-ink3">
      <p className={consoleChrome.metaLabel}>Authoring</p>
      <p>
        Use Create content on the catalog overview (or the + buttons in the tree) to add records.
      </p>
      <p>Select a problem item in the tree to edit its solutions and quiz.</p>
      <p>
        After creating a course, add a Structure → Taxonomy category with{' '}
        <code className="text-ink">sources: courseId</code> so it appears in Browse.
      </p>
      <p className="flex items-center gap-1">
        <PenLineIcon className="h-3 w-3" /> Cmd/Ctrl+S saves the open editor.
      </p>
    </div>
  );
}
