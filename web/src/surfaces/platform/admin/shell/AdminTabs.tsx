import { useRef, type KeyboardEvent, type ReactNode } from 'react';
import type { LucideIcon } from 'lucide-react';
import { cn } from '@linearbits/shared/ui/cn';
import { InfoButton, type AdminInfo } from '@admin/shell/InfoPopover';

export type AdminTabOption<T extends string> = {
  id: T;
  label: string;
  icon?: LucideIcon;
  badge?: ReactNode;
  disabled?: boolean;
  /**
   * What this tab is for. When any tab carries one, an eye button after the
   * tab list opens it for the selected tab, with the other tabs one click away.
   */
  info?: Omit<AdminInfo, 'related'> | undefined;
};

export function AdminTabs<T extends string>({
  id,
  label,
  tabs,
  value,
  onValueChange,
  className,
}: {
  id: string;
  label: string;
  tabs: readonly AdminTabOption<T>[];
  value: T;
  onValueChange: (value: T) => void;
  className?: string;
}) {
  const refs = useRef(new Map<T, HTMLButtonElement>());
  const enabledTabs = tabs.filter((tab) => !tab.disabled);
  const focusableId = enabledTabs.some((tab) => tab.id === value) ? value : enabledTabs[0]?.id;

  const selectedTab = tabs.find((tab) => tab.id === value);
  const hasInfo = tabs.some((tab) => tab.info);
  const info: AdminInfo | null =
    hasInfo && selectedTab
      ? {
          title: selectedTab.info?.title ?? selectedTab.label,
          summary: selectedTab.info?.summary ?? 'No description for this tab yet.',
          ...(selectedTab.info?.points ? { points: selectedTab.info.points } : {}),
          ...(selectedTab.info?.note ? { note: selectedTab.info.note } : {}),
          related: tabs
            .filter((tab) => tab.id !== value && tab.info)
            .map((tab) => ({ label: tab.label, summary: tab.info?.summary ?? '' })),
        }
      : null;

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>) => {
    if (enabledTabs.length === 0) return;
    const currentIndex = enabledTabs.findIndex(
      (tab) => refs.current.get(tab.id) === event.currentTarget,
    );
    if (currentIndex < 0) return;
    let nextIndex = currentIndex;
    const isRtl =
      typeof window !== 'undefined' &&
      window.getComputedStyle(event.currentTarget).direction === 'rtl';
    if (event.key === 'ArrowRight') {
      nextIndex = (currentIndex + (isRtl ? -1 : 1) + enabledTabs.length) % enabledTabs.length;
    } else if (event.key === 'ArrowLeft') {
      nextIndex = (currentIndex + (isRtl ? 1 : -1) + enabledTabs.length) % enabledTabs.length;
    } else if (event.key === 'ArrowDown') {
      nextIndex = (currentIndex + 1) % enabledTabs.length;
    } else if (event.key === 'ArrowUp') {
      nextIndex = (currentIndex - 1 + enabledTabs.length) % enabledTabs.length;
    } else if (event.key === 'Home') {
      nextIndex = 0;
    } else if (event.key === 'End') {
      nextIndex = enabledTabs.length - 1;
    } else {
      return;
    }
    event.preventDefault();
    const next = enabledTabs[nextIndex];
    if (!next) return;
    onValueChange(next.id);
    requestAnimationFrame(() => refs.current.get(next.id)?.focus());
  };

  const tablist = (
    <div
      role="tablist"
      aria-label={label}
      className={cn(
        'flex min-w-0 items-stretch gap-1 overflow-x-auto border-b border-border-default',
        info
          ? 'min-w-0 pe-5 [mask-image:linear-gradient(to_right,black_calc(100%-1.75rem),transparent_100%)] rtl:[mask-image:linear-gradient(to_left,black_calc(100%-1.75rem),transparent_100%)]'
          : className,
      )}
    >
      {tabs.map((tab) => {
        const selected = tab.id === value;
        const Icon = tab.icon;
        return (
          <button
            key={tab.id}
            ref={(node) => {
              if (node) refs.current.set(tab.id, node);
              else refs.current.delete(tab.id);
            }}
            type="button"
            role="tab"
            id={`${id}-tab-${tab.id}`}
            {...(selected ? { 'aria-controls': `${id}-panel-${tab.id}` } : {})}
            aria-selected={selected}
            tabIndex={tab.id === focusableId ? 0 : -1}
            disabled={tab.disabled}
            onClick={() => onValueChange(tab.id)}
            onKeyDown={onKeyDown}
            className={cn(
              'relative -mb-px inline-flex min-h-9 shrink-0 items-center justify-center gap-1.5 border-b-2 px-2.5 py-1 text-xs font-medium whitespace-nowrap outline-none transition-colors',
              selected
                ? 'border-brand text-ink'
                : 'border-transparent text-foreground-light hover:border-border-stronger hover:text-ink',
              'focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50',
            )}
          >
            {Icon ? <Icon className="h-3.5 w-3.5" aria-hidden="true" /> : null}
            <span>{tab.label}</span>
            {tab.badge !== undefined ? (
              <span className="rounded-full border border-border-muted bg-surface-200 px-1.5 py-px font-mono text-[12px] leading-tight tabular-nums text-foreground-lighter">
                {tab.badge}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );

  if (!info || !selectedTab) return tablist;
  const SelectedIcon = selectedTab.icon;
  return (
    <div className={cn('flex min-w-0 items-center gap-1.5', className)}>
      {tablist}
      <InfoButton
        info={info}
        label={`About the ${selectedTab.label} tab`}
        {...(SelectedIcon ? { icon: SelectedIcon } : {})}
      />
    </div>
  );
}
