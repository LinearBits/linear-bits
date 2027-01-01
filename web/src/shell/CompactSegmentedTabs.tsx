import type { KeyboardEvent } from 'react';
import { InfoIcon, type LucideIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';

export interface CompactSegmentedTab {
  label: string;
  meta: string;
  color: string;
  Icon: LucideIcon;
}

export function CompactSegmentedTabs<T extends CompactSegmentedTab>({
  tabs,
  activeKey,
  keyFor,
  onSelect,
  metaFor,
  controlsFor,
  ariaLabel,
  role = 'tablist',
  showInfo = false,
  grid = false,
  className,
  tabClassName,
  selectedClassName = 'bg-muted text-ink',
  idleClassName = 'text-muted-foreground hover:bg-muted/70 hover:text-ink',
}: {
  tabs: readonly T[];
  activeKey: string;
  keyFor: (tab: T) => string;
  onSelect: (tab: T) => void;
  metaFor?: (tab: T) => string;
  /** Id of the tabpanel each tab controls (role="tablist" only), for aria-controls linkage. */
  controlsFor?: (tab: T) => string | undefined;
  ariaLabel: string;
  role?: 'tablist' | 'group';
  showInfo?: boolean;
  grid?: boolean;
  className?: string;
  tabClassName?: string;
  selectedClassName?: string;
  idleClassName?: string;
}) {
  const activeIndex = Math.max(
    0,
    tabs.findIndex((tab) => keyFor(tab) === activeKey),
  );
  const moveTo = (index: number, event: KeyboardEvent<HTMLButtonElement>) => {
    const next = tabs[index];
    if (!next) return;
    event.preventDefault();
    onSelect(next);
    event.currentTarget.parentElement
      ?.querySelectorAll<HTMLButtonElement>('button')
      ?.[index]?.focus();
  };

  return (
    <div
      role={role}
      aria-label={ariaLabel}
      className={cn(
        'interview-segmented-tabs min-w-0 items-stretch overflow-hidden',
        grid ? 'grid' : 'flex',
        className,
      )}
      style={grid ? { gridTemplateColumns: `repeat(${tabs.length}, minmax(0, 1fr))` } : undefined}
    >
      {tabs.map((tab, index) => {
        const key = keyFor(tab);
        const selected = activeKey === key;
        const Icon = tab.Icon;
        const meta = metaFor?.(tab) ?? tab.meta;
        const controls = role === 'tablist' ? controlsFor?.(tab) : undefined;
        return (
          <button
            key={key}
            type="button"
            {...(role === 'tablist'
              ? {
                  role: 'tab',
                  'aria-selected': selected,
                  ...(controls ? { 'aria-controls': controls } : {}),
                }
              : { 'aria-pressed': selected })}
            tabIndex={index === activeIndex ? 0 : -1}
            onClick={(event) => {
              onSelect(tab);
              event.currentTarget.focus();
            }}
            onKeyDown={(event) => {
              if (tabs.length === 0) return;
              if (event.key === 'ArrowRight' || event.key === 'ArrowDown') {
                moveTo((index + 1) % tabs.length, event);
              } else if (event.key === 'ArrowLeft' || event.key === 'ArrowUp') {
                moveTo((index - 1 + tabs.length) % tabs.length, event);
              } else if (event.key === 'Home') {
                moveTo(0, event);
              } else if (event.key === 'End') {
                moveTo(tabs.length - 1, event);
              }
            }}
            className={cn(
              'relative flex min-w-0 items-start gap-1.5 border-e border-edge px-2 py-1 text-start last:border-e-0 transition-colors',
              !grid && 'flex-1 basis-0',
              selected ? selectedClassName : idleClassName,
              tabClassName,
            )}
          >
            {selected ? (
              <span
                className="absolute inset-x-0 top-0 h-px"
                style={{ background: tab.color }}
                aria-hidden
              />
            ) : null}
            <Icon className="mt-0.5 h-3 w-3 shrink-0" style={{ color: tab.color }} aria-hidden />
            <span className="min-w-0 leading-none">
              <span className={cn('block truncate font-semibold leading-none', chromeText.xs)}>
                {tab.label}
              </span>
              <span className="mt-0.5 block truncate text-[length:var(--fs-2xs)] font-normal leading-none text-muted-foreground">
                {meta}
              </span>
            </span>
            {showInfo ? (
              <InfoIcon
                className="mt-0.5 hidden size-2.5 shrink-0 text-muted-foreground/75 xl:block"
                aria-hidden
              />
            ) : null}
          </button>
        );
      })}
    </div>
  );
}
