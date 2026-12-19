import {
  useEffect,
  useId,
  useRef,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { ArrowLeft } from 'lucide-react';
import { cn } from './cn';
import { chromeText } from './chromeTypography';
import { PageContainer, type PageContainerSize } from './PageLayout';
import { focusRing } from './typography';

export interface WorkspaceHeaderTabItem {
  readonly id: string;
  readonly label: ReactNode;
  readonly badge?: ReactNode;
  readonly icon?: ReactNode;
  readonly disabled?: boolean | undefined;
  /** When set, renders a semantic link with `aria-current="page"` inside `<nav>` instead of `role="tab"`. */
  readonly href?: string | undefined;
  readonly elementId?: string | undefined;
  readonly controlsId?: string | undefined;
}

export interface WorkspacePageHeaderProps {
  /** Compact leading icon glyph inside a token-bound square tile. */
  readonly icon?: ReactNode;
  /** Optional accent color for tinting the icon tile border/text. */
  readonly accent?: string | undefined;
  /** Primary visible heading for the page. */
  readonly title: ReactNode;
  /** Accessible heading level (`1` by default; pass `2` when an outer view owns `<h1>`). */
  readonly headingLevel?: 1 | 2 | undefined;
  /** Short one-line summary shown next to or under the title. */
  readonly subtitle?: ReactNode;
  /** Compact count/status badges displayed beside the title. */
  readonly meta?: ReactNode;
  /** Optional back button callback for nested detail screens. */
  readonly onBack?: (() => void) | undefined;
  readonly backLabel?: string | undefined;
  /** Inline single-row view tabs (structured items or custom JSX). */
  readonly tabs?: readonly WorkspaceHeaderTabItem[] | ReactNode | undefined;
  readonly activeTab?: string | undefined;
  readonly onTabChange?: ((id: string, event: MouseEvent<HTMLElement>) => void) | undefined;
  readonly tabsLabel?: string | undefined;
  readonly tabsDataTour?: string | undefined;
  /** Trailing action controls aligned to the right edge of the header row. */
  readonly actions?: ReactNode;
  /** Optional content container max-width so header content aligns with `PageContainer`. */
  readonly containerSize?: PageContainerSize | undefined;
  readonly className?: string | undefined;
  readonly innerClassName?: string | undefined;
  readonly id?: string | undefined;
}

function isTabItemArray(
  value: WorkspacePageHeaderProps['tabs'],
): value is readonly WorkspaceHeaderTabItem[] {
  return Array.isArray(value);
}

interface WorkspaceHeaderTabListProps {
  readonly items: readonly WorkspaceHeaderTabItem[];
  readonly activeTab?: string | undefined;
  readonly onTabChange?: ((id: string, event: MouseEvent<HTMLElement>) => void) | undefined;
  readonly label: string;
  readonly dataTour?: string | undefined;
}

function WorkspaceHeaderTabList({
  items,
  activeTab,
  onTabChange,
  label,
  dataTour,
}: WorkspaceHeaderTabListProps) {
  const listRef = useRef<HTMLDivElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const hasLinks = items.some((item) => item.href != null);

  useEffect(() => {
    const container = hasLinks ? navRef.current : listRef.current;
    const activeEl = container?.querySelector<HTMLElement>(
      '[aria-current="page"], [aria-selected="true"]',
    );
    if (activeEl && typeof activeEl.scrollIntoView === 'function') {
      activeEl.scrollIntoView({ inline: 'nearest', block: 'nearest' });
    }
  }, [activeTab, hasLinks]);

  if (hasLinks) {
    return (
      <nav
        ref={navRef}
        aria-label={label}
        data-tour={dataTour}
        className="flex min-w-0 max-w-full flex-nowrap items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {items.map((item) => {
          const active = item.id === activeTab;
          return (
            <a
              key={item.id}
              href={item.href ?? '#'}
              aria-current={active ? 'page' : undefined}
              onClick={(event) => {
                if (item.disabled) {
                  event.preventDefault();
                  return;
                }
                onTabChange?.(item.id, event);
              }}
              className={cn(
                focusRing,
                chromeText.xs,
                'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 px-2.5 py-1.5 font-medium no-underline transition-colors motion-reduce:transition-none pointer-coarse:min-h-11',
                active ? 'border-accent text-ink' : 'border-transparent text-ink3 hover:text-ink',
                item.disabled && 'pointer-events-none opacity-50',
              )}
            >
              {item.icon ? (
                <span aria-hidden="true" className="shrink-0 [&>svg]:size-3.5">
                  {item.icon}
                </span>
              ) : null}
              <span>{item.label}</span>
              {item.badge !== undefined ? (
                <span className="rounded bg-panel2 px-1.5 py-0.5 text-xs leading-none tabular-nums text-ink3">
                  {item.badge}
                </span>
              ) : null}
            </a>
          );
        })}
      </nav>
    );
  }

  const enabledIndices = items.reduce<number[]>((acc, item, index) => {
    if (!item.disabled) acc.push(index);
    return acc;
  }, []);
  const selectedIndex = items.findIndex((item) => item.id === activeTab && !item.disabled);
  const focusableIndex = selectedIndex >= 0 ? selectedIndex : (enabledIndices[0] ?? 0);

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (enabledIndices.length === 0) return;
    const target = event.target as HTMLElement | null;
    const currentIdxAttr = target?.dataset['tabIndex'];
    if (currentIdxAttr == null) return;
    const currentIdx = Number(currentIdxAttr);
    const pos = enabledIndices.indexOf(currentIdx);
    if (pos < 0) return;

    let nextIdx: number | undefined;
    if (event.key === 'ArrowRight') {
      nextIdx = enabledIndices[(pos + 1) % enabledIndices.length];
    } else if (event.key === 'ArrowLeft') {
      nextIdx = enabledIndices[(pos - 1 + enabledIndices.length) % enabledIndices.length];
    } else if (event.key === 'Home') {
      nextIdx = enabledIndices[0];
    } else if (event.key === 'End') {
      nextIdx = enabledIndices[enabledIndices.length - 1];
    }
    if (nextIdx === undefined) return;
    event.preventDefault();
    const tabEl = listRef.current?.querySelector<HTMLButtonElement>(
      `[data-tab-index="${nextIdx}"]`,
    );
    tabEl?.focus();
    const nextItem = items[nextIdx];
    if (nextItem && nextItem.id !== activeTab) {
      tabEl?.click();
    }
  };

  return (
    <div
      ref={listRef}
      role="tablist"
      aria-label={label}
      data-tour={dataTour}
      onKeyDown={handleKeyDown}
      className="flex min-w-0 max-w-full flex-nowrap items-center gap-1 overflow-x-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
    >
      {items.map((item, index) => {
        const active = item.id === activeTab;
        return (
          <button
            key={item.id}
            id={item.elementId}
            type="button"
            role="tab"
            data-tab-index={index}
            aria-selected={active}
            aria-controls={item.controlsId}
            disabled={item.disabled}
            tabIndex={index === focusableIndex ? 0 : -1}
            onClick={(event) => onTabChange?.(item.id, event)}
            className={cn(
              focusRing,
              chromeText.xs,
              'inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap border-b-2 px-2.5 py-1.5 font-medium transition-colors motion-reduce:transition-none pointer-coarse:min-h-11 disabled:cursor-not-allowed disabled:opacity-50',
              active ? 'border-accent text-ink' : 'border-transparent text-ink3 hover:text-ink',
            )}
          >
            {item.icon ? (
              <span aria-hidden="true" className="shrink-0 [&>svg]:size-3.5">
                {item.icon}
              </span>
            ) : null}
            <span>{item.label}</span>
            {item.badge !== undefined ? (
              <span className="rounded-full bg-panel2 px-1.5 py-0.5 text-[10px] leading-none tabular-nums text-ink3">
                {item.badge}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

/**
 * Canonical static, single-row internal page header across all workspaces.
 * No breadcrumbs, no scroll reactivity, and at most one compact inline view switcher.
 */
export function WorkspacePageHeader({
  icon,
  accent,
  title,
  headingLevel = 1,
  subtitle,
  meta,
  onBack,
  backLabel = 'Back',
  tabs,
  activeTab,
  onTabChange,
  tabsLabel = 'View tabs',
  tabsDataTour,
  actions,
  containerSize,
  className,
  innerClassName,
  id,
}: WorkspacePageHeaderProps) {
  const autoTitleId = useId();
  const titleId = id ?? autoTitleId;
  const Heading = headingLevel === 2 ? 'h2' : 'h1';

  const rowContent = (
    <div
      className={cn(
        'flex min-h-12 w-full min-w-0 flex-wrap items-center gap-x-4 gap-y-2',
        innerClassName,
      )}
    >
      <div className="flex min-w-0 items-center gap-2.5">
        {onBack ? (
          <button
            type="button"
            onClick={onBack}
            aria-label={backLabel}
            className={cn(
              focusRing,
              'grid size-7 shrink-0 place-items-center rounded-[var(--radius)] border border-edge bg-panel2 text-ink3 transition-colors motion-reduce:transition-none hover:text-ink pointer-coarse:size-11',
            )}
          >
            <ArrowLeft className="size-3.5" aria-hidden="true" />
          </button>
        ) : null}

        {icon ? (
          <span
            aria-hidden="true"
            className="grid size-7 shrink-0 place-items-center rounded-[var(--radius)] border border-edge bg-panel2 text-ink2 [&>svg]:size-3.5"
            style={
              accent
                ? {
                    borderColor: `color-mix(in srgb, ${accent} 32%, var(--border))`,
                    color: accent,
                  }
                : undefined
            }
          >
            {icon}
          </span>
        ) : null}

        <div className="flex min-w-0 flex-wrap items-baseline gap-x-2.5 gap-y-0.5">
          <Heading
            id={titleId}
            className="m-0 min-w-0 truncate text-base font-semibold leading-tight tracking-tight text-ink"
          >
            {title}
          </Heading>
          {subtitle ? (
            <p className="m-0 w-full min-w-0 truncate text-xs text-ink3 md:w-auto">{subtitle}</p>
          ) : null}
        </div>

        {meta ? <div className="flex min-w-0 shrink-0 items-center gap-1.5">{meta}</div> : null}
      </div>

      {tabs != null ? (
        <div className="w-full min-w-0 max-w-full sm:w-auto">
          {isTabItemArray(tabs) ? (
            <WorkspaceHeaderTabList
              items={tabs}
              activeTab={activeTab}
              onTabChange={onTabChange}
              label={tabsLabel}
              dataTour={tabsDataTour}
            />
          ) : (
            tabs
          )}
        </div>
      ) : null}

      {actions != null && actions !== false ? (
        <div className="ms-auto flex min-w-0 max-w-full flex-wrap items-center justify-end gap-1.5">
          {actions}
        </div>
      ) : null}
    </div>
  );

  return (
    <header
      data-slot="workspace-page-header"
      className={cn(
        'w-full min-w-0 shrink-0 border-b border-edge bg-panel px-4 py-1.5 sm:px-6',
        className,
      )}
    >
      {containerSize ? (
        <PageContainer size={containerSize} className="px-0 sm:px-0">
          {rowContent}
        </PageContainer>
      ) : (
        rowContent
      )}
    </header>
  );
}
