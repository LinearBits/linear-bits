import {
  useEffect,
  useId,
  useRef,
  type ComponentPropsWithoutRef,
  type KeyboardEvent,
  type MouseEvent,
  type ReactNode,
} from 'react';
import { ArrowLeftIcon } from 'lucide-react';
import { cn } from './cn';
import { chromeText } from './chromeTypography';
import { PageContainer, type PageContainerSize } from './PageContainer';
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

export interface WorkspacePageHeaderProps extends Omit<
  ComponentPropsWithoutRef<'header'>,
  'id' | 'title'
> {
  /** Compact leading icon glyph inside a token-bound square tile. */
  readonly icon?: ReactNode;
  /** Optional accent color for tinting the icon tile border/text. */
  readonly accent?: string | undefined;
  /** Primary visible heading for the page. */
  readonly title: ReactNode;
  /** Accessible heading level (`1` by default; pass `2` when an outer view owns `<h1>`). */
  readonly headingLevel?: 1 | 2 | undefined;
  /** Parent area shown before the title ("Sales / Orders"); hidden on phones. */
  readonly eyebrow?: ReactNode;
  /** Small control attached to the title, such as an info button. */
  readonly titleAccessory?: ReactNode;
  /** Short one-line summary shown next to or under the title. */
  readonly subtitle?: ReactNode;
  /** Compact count/status badges displayed beside the title. */
  readonly meta?: ReactNode;
  /** Optional back button callback for nested detail screens. */
  readonly onBack?: (() => void) | undefined;
  /** Use instead of `onBack` when the way back is another page. */
  readonly backHref?: string | undefined;
  readonly backLabel?: string | undefined;
  /** Inline single-row view tabs (structured items or custom JSX). */
  readonly tabs?: readonly WorkspaceHeaderTabItem[] | ReactNode | undefined;
  readonly activeTab?: string | undefined;
  readonly onTabChange?: ((id: string, event: MouseEvent<HTMLElement>) => void) | undefined;
  readonly tabsLabel?: string | undefined;
  readonly tabsDataTour?: string | undefined;
  /** Trailing action controls aligned to the right edge of the header row. */
  readonly actions?: ReactNode;
  /** Standing page tools (density, view options, pin); they keep the title's row on phones. */
  readonly tools?: ReactNode;
  /**
   * `page` is the full-width bar under the app header. `inline` titles a page from
   * inside its own body, without the bar's surface and gutters. `section` is the
   * same at subheading size.
   */
  readonly variant?: 'page' | 'inline' | 'section' | undefined;
  /** Inline controls between the title and the actions: stat pills, a search box. */
  readonly children?: ReactNode;
  /** Optional content container max-width so header content aligns with `PageContainer`. */
  readonly containerSize?: PageContainerSize | undefined;
  readonly className?: string | undefined;
  readonly innerClassName?: string | undefined;
  readonly identityClassName?: string | undefined;
  readonly actionsClassName?: string | undefined;
  /** Id of the heading, for `aria-labelledby`. */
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
    const rtl = getComputedStyle(event.currentTarget).direction === 'rtl';
    if (event.key === 'ArrowRight') {
      nextIdx = enabledIndices[(pos + (rtl ? -1 : 1) + enabledIndices.length) % enabledIndices.length];
    } else if (event.key === 'ArrowLeft') {
      nextIdx = enabledIndices[(pos + (rtl ? 1 : -1) + enabledIndices.length) % enabledIndices.length];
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
              <span className="rounded-full bg-panel2 px-1.5 py-0.5 text-[12px] leading-none tabular-nums text-ink3">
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
  eyebrow,
  titleAccessory,
  subtitle,
  meta,
  onBack,
  backHref,
  backLabel = 'Back',
  tabs,
  activeTab,
  onTabChange,
  tabsLabel = 'View tabs',
  tabsDataTour,
  actions,
  tools,
  variant = 'page',
  containerSize,
  className,
  innerClassName,
  identityClassName,
  actionsClassName,
  id,
  children,
  ...rest
}: WorkspacePageHeaderProps) {
  const autoTitleId = useId();
  const titleId = id ?? autoTitleId;
  const Heading = headingLevel === 2 ? 'h2' : 'h1';
  const hasActions = actions != null && actions !== false;
  const hasTools = tools != null && tools !== false;

  const backClass = cn(
    focusRing,
    'grid size-7 shrink-0 place-items-center rounded-[var(--radius)] border border-edge bg-panel2 text-ink3 transition-colors motion-reduce:transition-none hover:text-ink pointer-coarse:size-11',
  );
  const backIcon = <ArrowLeftIcon className="size-3.5 rtl:-scale-x-100" aria-hidden="true" />;

  const actionGroup = hasActions ? (
    <div
      data-slot="workspace-page-header-actions"
      className={cn(
        'ms-auto flex min-w-0 max-w-full flex-wrap items-center justify-end gap-1.5 pointer-coarse:[&>:is(a,button,input,select)]:min-h-11',
        hasTools && 'max-sm:order-last max-sm:ms-0 max-sm:w-full max-sm:justify-start',
        actionsClassName,
      )}
    >
      {actions}
    </div>
  ) : null;
  const toolGroup = hasTools ? (
    <div
      data-slot="workspace-page-header-tools"
      className={cn('flex shrink-0 items-center gap-0.5', !hasActions && 'ms-auto')}
    >
      {tools}
    </div>
  ) : null;

  const rowContent = (
    <div
      className={cn(
        'flex w-full min-w-0 flex-wrap items-center gap-x-4 gap-y-2',
        variant === 'page' ? 'min-h-11' : 'min-h-9',
        innerClassName,
      )}
    >
      <div
        className={cn(
          'flex min-w-0 flex-wrap items-center gap-x-2.5 gap-y-1',
          tabs == null && children == null && 'flex-1 basis-48',
          identityClassName,
        )}
      >
        {backHref ? (
          <a href={backHref} aria-label={backLabel} className={backClass}>
            {backIcon}
          </a>
        ) : onBack ? (
          <button
            type="button"
            tabIndex={0}
            onClick={onBack}
            aria-label={backLabel}
            className={backClass}
          >
            {backIcon}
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
          {eyebrow ? (
            <p className="m-0 hidden shrink-0 items-baseline gap-2 text-xs text-ink3 sm:flex">
              {eyebrow}
              <span aria-hidden="true" className="text-ink3/60">
                /
              </span>
            </p>
          ) : null}
          <Heading
            id={titleId}
            className={cn(
              'm-0 min-w-0 truncate font-medium tracking-tight text-ink',
              variant === 'section' ? 'text-base leading-6' : 'text-lg leading-7 sm:text-xl',
            )}
          >
            {title}
          </Heading>
          {titleAccessory}
          {subtitle ? (
            <p className="m-0 line-clamp-2 w-full min-w-0 max-w-[75ch] text-xs text-ink3 md:w-auto">
              {subtitle}
            </p>
          ) : null}
        </div>

        {meta ? (
          <div className="flex min-w-0 max-w-full flex-wrap items-center gap-1.5">{meta}</div>
        ) : null}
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

      {children}

      {actionGroup && toolGroup ? (
        // One group from tablet size up, so the tools never fall onto a row of their own.
        <div className="contents sm:ms-auto sm:flex sm:min-w-0 sm:max-w-full sm:items-center sm:gap-x-4">
          {actionGroup}
          {toolGroup}
        </div>
      ) : (
        (actionGroup ?? toolGroup)
      )}
    </div>
  );

  return (
    <header
      {...rest}
      data-slot="workspace-page-header"
      className={cn(
        'w-full min-w-0 shrink-0 border-b border-border-default',
        variant === 'page' ? 'bg-studio px-4 py-1.5 sm:px-6' : 'pb-2.5',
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
