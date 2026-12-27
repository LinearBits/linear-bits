import {
  useCallback,
  useEffect,
  useRef,
  type ComponentProps,
  type CSSProperties,
  type FormHTMLAttributes,
  type HTMLAttributes,
  type ReactNode,
  type Ref,
  type RefCallback,
  type RefObject,
} from 'react';
import { cn, EmptyState } from './base';

const stickyBars = new WeakMap<HTMLElement, Map<HTMLElement, number>>();

/** Publishes the tallest top-sticky toolbar's height on the page body (`--erp-sticky-offset`). */
function publishStickyOffset(body: HTMLElement) {
  const heights = stickyBars.get(body);
  const tallest = heights?.size ? Math.max(...heights.values()) : 0;
  if (tallest > 0) {
    body.style.setProperty('--erp-sticky-offset', `calc(${tallest}px + var(--erp-gap, 0.5rem))`);
  } else body.style.removeProperty('--erp-sticky-offset');
}

/** The nearest ancestor that scrolls vertically (or may: overflow auto/scroll). */
function scrollParent(node: HTMLElement): HTMLElement | null {
  for (let el = node.parentElement; el; el = el.parentElement) {
    const { overflowY } = getComputedStyle(el);
    if (overflowY === 'auto' || overflowY === 'scroll') return el;
  }
  return null;
}

/**
 * While a toolbar sticks to the top of the page body, the split view's
 * inspector (and anything else reading `--erp-sticky-offset`) sits below it
 * instead of under it. Bars inside their own scroller (an inspector) don't count.
 */
function useStickyOffset(
  ref: RefObject<HTMLDivElement | null>,
  active: boolean,
  from: 'lg' | undefined,
) {
  useEffect(() => {
    const bar = ref.current;
    const body = bar?.closest<HTMLElement>('.erp-page__body');
    if (!active || !bar || !body || typeof ResizeObserver === 'undefined') return undefined;
    if (scrollParent(bar) !== body) return undefined;
    let heights = stickyBars.get(body);
    if (!heights) {
      heights = new Map();
      stickyBars.set(body, heights);
    }
    const map = heights;
    // A bar that sticks only from lg holds no offset while it scrolls away on narrow screens.
    const wide =
      from === 'lg' && typeof window.matchMedia === 'function'
        ? window.matchMedia('(min-width: 1024px)')
        : null;
    const measure = () => {
      if (wide && !wide.matches) map.delete(bar);
      else map.set(bar, bar.getBoundingClientRect().height);
      publishStickyOffset(body);
    };
    // At once: what scrolls into view as the page opens needs the offset before the first resize.
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(bar);
    wide?.addEventListener('change', measure);
    return () => {
      observer.disconnect();
      wide?.removeEventListener('change', measure);
      map.delete(bar);
      publishStickyOffset(body);
    };
  }, [ref, active, from]);
}

export interface PageToolbarProps extends Omit<
  HTMLAttributes<HTMLDivElement>,
  'children' | 'role' | 'aria-label'
> {
  readonly label: string;
  readonly start?: ReactNode;
  readonly end?: ReactNode;
  readonly children?: ReactNode;
  /**
   * Floats the bar over the scrolling page body: at the top (`true`), at the
   * bottom for a form's save bar (`'bottom'`), or below the page's top-sticky
   * bar for a bar nested in a section (`'below'`, which adds no offset of its own).
   */
  readonly sticky?: boolean | 'bottom' | 'below' | undefined;
  /** Sticks only on wide screens, where a wrapped bar would not eat a phone's height. */
  readonly stickyFrom?: 'lg' | undefined;
  /** `end` lines controls up on their bottom edge, for rows that mix labelled fields with buttons. */
  readonly align?: 'center' | 'end' | undefined;
  /**
   * On paper: `'params'` prints the bar's report parameters (field values, the
   * chosen segment, switch states, and a `SearchField` with text as
   * `Label: “text”`; buttons and empty searches stay off), `'hide'` drops it.
   * By default only a bar holding labelled `Field`s prints.
   */
  readonly print?: 'params' | 'hide' | undefined;
  readonly className?: string | undefined;
}

/**
 * One aligned row of controls: search and filters at the start, view toggles
 * and actions pinned to the end; it wraps cleanly on narrow screens.
 */
export function PageToolbar({
  label,
  start,
  end,
  children,
  sticky = false,
  stickyFrom,
  align = 'center',
  print,
  className,
  ...rest
}: PageToolbarProps) {
  const ref = useRef<HTMLDivElement>(null);
  const items = align === 'end' ? 'items-end' : 'items-center';
  useStickyOffset(ref, sticky === true, stickyFrom);
  return (
    <div
      data-print={print}
      {...rest}
      ref={ref}
      role="group"
      aria-label={label}
      data-sticky={sticky ? (sticky === true ? 'top' : sticky) : undefined}
      className={cn(
        'erp-toolbar flex flex-wrap',
        items,
        sticky && (stickyFrom === 'lg' ? 'erp-toolbar--sticky-lg' : 'erp-toolbar--sticky'),
        className,
      )}
    >
      {start && (
        <div className={cn('erp-toolbar__start flex min-w-0 flex-[1_1_16rem] flex-wrap', items)}>
          {start}
        </div>
      )}
      {children}
      {end && (
        <div className={cn('erp-toolbar__end ms-auto flex flex-wrap justify-end gap-1.5', items)}>
          {end}
        </div>
      )}
    </div>
  );
}

/** One ref callback for a block that renders one of several tags (the tags' ref types differ). */
function useElementRef(ref: Ref<HTMLElement> | undefined): RefCallback<HTMLElement> {
  return useCallback<RefCallback<HTMLElement>>(
    (node) => {
      if (typeof ref === 'function') return ref(node);
      if (ref) ref.current = node;
      return undefined;
    },
    [ref],
  );
}

export interface PageGridProps extends Omit<HTMLAttributes<HTMLElement>, 'children'> {
  /** Narrowest a column may get (any CSS length). */
  readonly min?: string | undefined;
  readonly as?: 'div' | 'ul' | 'ol' | 'dl' | 'nav' | undefined;
  /** Stretch a short row of cards across the width instead of leaving empty columns. */
  readonly fit?: boolean | undefined;
  /** `start` keeps each card its own height (a folded section beside an open one). */
  readonly align?: 'stretch' | 'start' | undefined;
  readonly children: ReactNode;
  readonly label?: string | undefined;
  readonly ref?: Ref<HTMLElement> | undefined;
}

/** A responsive card grid whose columns fit `min` and whose gaps follow the density. */
export function PageGrid({
  min = '16rem',
  as: Tag = 'div',
  fit = false,
  align = 'stretch',
  children,
  className,
  label,
  style,
  role,
  ref,
  ...rest
}: PageGridProps) {
  const isList = Tag === 'ul' || Tag === 'ol';
  const elementRef = useElementRef(ref);
  return (
    <Tag
      {...rest}
      ref={elementRef}
      role={role ?? (isList ? 'list' : undefined)}
      aria-label={label ?? rest['aria-label']}
      data-fit={fit || undefined}
      data-align={align === 'start' ? 'start' : undefined}
      className={cn('erp-grid', Tag !== 'div' && Tag !== 'nav' && 'm-0 list-none p-0', className)}
      style={{ ...style, '--erp-grid-min': min } as CSSProperties}
    >
      {children}
    </Tag>
  );
}

export interface PageStackProps
  extends
    Omit<HTMLAttributes<HTMLElement>, 'children'>,
    Pick<
      FormHTMLAttributes<HTMLFormElement>,
      'action' | 'method' | 'noValidate' | 'autoComplete' | 'encType' | 'target' | 'name'
    > {
  readonly children: ReactNode;
  /** Uses the smaller item gap instead of the section gap. */
  readonly tight?: boolean | undefined;
  /**
   * `section` for a named region (pass `aria-labelledby`), `article` for a
   * document (a payslip), `ul`/`ol` for a list, `dl` for facts, `form` for a
   * form (its attributes and `onSubmit` pass through).
   */
  readonly as?: 'div' | 'section' | 'article' | 'ul' | 'ol' | 'dl' | 'form' | undefined;
  readonly ref?: Ref<HTMLElement> | undefined;
}

/** A vertical stack with the density's section rhythm between its children. */
export function PageStack({
  children,
  className,
  tight = false,
  as: Tag = 'div',
  role,
  ref,
  ...rest
}: PageStackProps) {
  const isList = Tag === 'ul' || Tag === 'ol';
  const elementRef = useElementRef(ref);
  return (
    <Tag
      {...rest}
      ref={elementRef}
      role={role ?? (isList ? 'list' : undefined)}
      className={cn(
        'erp-stack',
        tight && 'erp-stack--tight',
        (isList || Tag === 'dl') && 'm-0 list-none p-0',
        className,
      )}
    >
      {children}
    </Tag>
  );
}

export interface PageColumnsProps extends Omit<HTMLAttributes<HTMLElement>, 'children'> {
  readonly cols?: 2 | 3 | 4 | undefined;
  readonly template?: string | undefined;
  readonly align?: 'start' | 'stretch' | undefined;
  /**
   * The width the columns start at: `lg` (default), `sm` or `md` for short
   * side-by-side pairs, `xl` for a pair that shares the row with an inspector.
   */
  readonly from?: 'sm' | 'md' | 'lg' | 'xl' | undefined;
  /** `ol`/`ul` for a list of steps or cards (list semantics kept). */
  readonly as?: 'div' | 'ol' | 'ul' | undefined;
  readonly children: ReactNode;
}

/**
 * Side-by-side sections: one column on narrow screens, `cols` from `lg`, with
 * the section gap. `template` sets uneven tracks (`'2fr 1fr'`) instead.
 */
export function PageColumns({
  cols = 2,
  template,
  align = 'start',
  from = 'lg',
  as: Tag = 'div',
  children,
  className,
  style,
  role,
  ...rest
}: PageColumnsProps) {
  const isList = Tag === 'ol' || Tag === 'ul';
  return (
    <Tag
      {...rest}
      role={role ?? (isList ? 'list' : undefined)}
      data-align={align === 'start' ? 'start' : undefined}
      data-from={from === 'lg' ? undefined : from}
      className={cn('erp-columns', isList && 'm-0 list-none p-0', className)}
      style={
        {
          ...style,
          '--erp-columns': template ?? `repeat(${cols}, minmax(0, 1fr))`,
        } as CSSProperties
      }
    >
      {children}
    </Tag>
  );
}

/**
 * A first-run or cleared view drawn as a dashed panel around `EmptyState`, for
 * a page or section body that has nothing to show yet.
 */
export function PageEmpty({ className, ...empty }: ComponentProps<typeof EmptyState>) {
  return (
    <div
      className={cn(
        'rounded-[var(--radius)] border border-dashed border-edge2 bg-panel',
        className,
      )}
    >
      <EmptyState {...empty} />
    </div>
  );
}
