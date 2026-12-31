import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useId,
  useState,
  useSyncExternalStore,
  type ElementType,
  type ReactNode,
} from 'react';
import { ChevronRightIcon, type LucideIcon } from 'lucide-react';
import type { ModuleHue } from '../../hues';
import { chromeText, cn, focusRing } from './base';
import { formatCount } from './format';
import { usePageKitHost, useScreenKey, useScreenPref } from './pagePrefs';
import { focusLanding } from './focusRescue';
import { PanelBoundary } from './PanelBoundary';

/* ── Section registry: lets the page's view options fold every section ── */

/** A folding section on the page and whether it starts folded. */
export interface RegisteredSection {
  readonly id: string;
  readonly defaultCollapsed: boolean;
  /** Folds a section that keeps its state locally (`remember={false}`) instead of in the prefs. */
  readonly setFolded?: ((folded: boolean) => void) | undefined;
}

export interface SectionRegistry {
  readonly register: (
    id: string,
    defaultCollapsed: boolean,
    setFolded?: (folded: boolean) => void,
  ) => () => void;
  readonly subscribe: (listener: () => void) => () => void;
  readonly snapshot: () => readonly RegisteredSection[];
}

export function createSectionRegistry(): SectionRegistry {
  const entries = new Map<
    string,
    {
      count: number;
      defaultCollapsed: boolean;
      setters: Set<(folded: boolean) => void>;
    }
  >();
  const listeners = new Set<() => void>();
  let list: readonly RegisteredSection[] = [];
  const publish = () => {
    list = [...entries].map(([id, entry]) => ({
      id,
      defaultCollapsed: entry.defaultCollapsed,
      setFolded: entry.setters.size
        ? (folded: boolean) => {
            for (const set of entry.setters) set(folded);
          }
        : undefined,
    }));
    for (const listener of listeners) listener();
  };
  return {
    register(id, defaultCollapsed, setFolded) {
      const entry = entries.get(id);
      if (entry) {
        entry.count += 1;
        if (setFolded) {
          entry.setters.add(setFolded);
          publish();
        }
      } else {
        entries.set(id, {
          count: 1,
          defaultCollapsed,
          setters: new Set(setFolded ? [setFolded] : []),
        });
        publish();
      }
      return () => {
        const current = entries.get(id);
        if (!current) return;
        current.count -= 1;
        const hadSetter = setFolded ? current.setters.delete(setFolded) : false;
        if (current.count <= 0) {
          entries.delete(id);
          publish();
        } else if (hadSetter) publish();
      };
    },
    subscribe(listener) {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    snapshot: () => list,
  };
}

/** The stored value that shows `id` open (`folded` false) or folded, given its default. */
export function sectionFoldValue(section: RegisteredSection, folded: boolean): boolean | undefined {
  return folded === section.defaultCollapsed ? undefined : folded;
}

const SectionRegistryContext = createContext<SectionRegistry | null>(null);
export const SectionRegistryProvider = SectionRegistryContext.Provider;

const NO_SECTIONS: readonly RegisteredSection[] = [];
const noop = () => () => undefined;

/** The folding sections on the current page. */
export function useRegisteredSections(
  registry: SectionRegistry | null,
): readonly RegisteredSection[] {
  return useSyncExternalStore(
    registry?.subscribe ?? noop,
    registry?.snapshot ?? (() => NO_SECTIONS),
    () => NO_SECTIONS,
  );
}

/** The screen-pref key a section's folded state is stored under. */
export function sectionPrefKey(id: string): string {
  return `section:${id}`;
}

/** `data-*` attributes a kit block passes to its outer element (`data-print="hide"`). */
export type DataAttributes = {
  readonly [attribute: `data-${string}`]: string | number | boolean | undefined;
};

/**
 * The id a titled section remembers its fold under ("Open invoices" →
 * "open-invoices"), for `useExpandSection` when only the title is known.
 */
export function sectionIdFrom(title: string): string {
  return (
    title
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '') || 'section'
  );
}

export interface PageSectionProps extends DataAttributes {
  /** Stable id for remembering the folded state; derived from `title` when omitted. */
  readonly id?: string | undefined;
  readonly title?: ReactNode;
  readonly description?: ReactNode;
  readonly icon?: LucideIcon | undefined;
  /** A live figure beside the title (records in the section). */
  readonly count?: number | undefined;
  readonly actions?: ReactNode;
  readonly children: ReactNode;
  /** Folding is on whenever there is a title, unless turned off here. */
  readonly collapsible?: boolean | undefined;
  readonly defaultCollapsed?: boolean | undefined;
  /** Pads the body with the density's panel padding. */
  readonly padded?: boolean | undefined;
  readonly className?: string | undefined;
  readonly bodyClassName?: string | undefined;
  /** Heading level for the title (default 2). */
  readonly level?: 2 | 3 | undefined;
  /** DOM id on the `<section>` (an in-page anchor); `id` is only the preference key. */
  readonly domId?: string | undefined;
  /** A named page region (landmark) — for a screen's main work areas, not every card. */
  readonly landmark?: boolean | undefined;
  /** Gives the section its own hue (`data-erp-hue`) instead of the screen's. */
  readonly hue?: ModuleHue | undefined;
  /** No frame of its own: blocks stacked inside an inspector or another panel, a rule between them. */
  readonly flush?: boolean | undefined;
  /**
   * Keep the folded state for this visit only instead of in the synced screen
   * prefs (per-record groups such as one section per supplier).
   */
  readonly remember?: boolean | undefined;
  /** Leave the description visible while folded (a one-line summary of what is inside). */
  readonly keepDescription?: boolean | undefined;
  /**
   * A render error in the body stays in the body (`PanelBoundary`): a failure
   * card with a retry replaces it and the rest of the page keeps working.
   * On by default for a titled section.
   */
  readonly isolate?: boolean | undefined;
  /**
   * Retries an isolated body that failed when any of these values changes:
   * the selected record, day, or filter the body shows.
   */
  readonly resetKeys?: readonly unknown[] | undefined;
  /** Stacks the body's children with the section rhythm (`true`) or the item gap (`'tight'`). */
  readonly stack?: boolean | 'tight' | undefined;
}

/**
 * Moves focus to a section's heading by its `domId`: the fold button, or the
 * heading itself when the section does not fold. For a control that just
 * disappeared (an approved row, a cleared list), or a contents link.
 * `preventScroll` leaves the scroll to a smooth `useExpandSection` jump.
 * Returns whether it focused.
 */
export function focusSectionHeading(
  domId: string,
  { preventScroll = false }: { readonly preventScroll?: boolean | undefined } = {},
): boolean {
  const section = document.getElementById(domId);
  const head = section
    ? Array.from(section.children).find((child) => child.classList.contains('erp-section__head'))
    : undefined;
  const heading = head?.querySelector<HTMLElement>('h2, h3');
  if (!heading) return false;
  const target = heading.querySelector<HTMLElement>('button') ?? heading;
  if (target === heading && !heading.hasAttribute('tabindex')) heading.tabIndex = -1;
  focusLanding(target, { preventScroll });
  return document.activeElement === target;
}

/**
 * A titled panel the viewer can fold away; the choice is remembered for the
 * screen, and the page's view options can expand or collapse all of them.
 */
export function PageSection({
  id,
  title,
  description,
  icon: Icon,
  count,
  actions,
  children,
  collapsible = true,
  defaultCollapsed = false,
  padded = false,
  className,
  bodyClassName,
  level = 2,
  domId,
  landmark = false,
  hue,
  flush = false,
  remember = true,
  keepDescription = false,
  isolate,
  resetKeys,
  stack,
  ...dataAttributes
}: PageSectionProps) {
  const bodyId = useId();
  const headingId = useId();
  const sectionId = id ?? (typeof title === 'string' ? sectionIdFrom(title) : undefined);
  const canFold = Boolean(collapsible && title && sectionId);
  const registry = useContext(SectionRegistryContext);
  const [storedCollapsed, setStoredCollapsed] = useScreenPref<boolean>(
    sectionPrefKey(sectionId ?? ''),
    defaultCollapsed,
  );
  const [localCollapsed, setLocalCollapsed] = useState(defaultCollapsed);
  const collapsed = remember ? storedCollapsed : localCollapsed;
  const setCollapsed = remember ? setStoredCollapsed : setLocalCollapsed;
  const folded = canFold && collapsed;

  useEffect(() => {
    if (!canFold || !registry || !sectionId) return undefined;
    return registry.register(sectionId, defaultCollapsed, remember ? undefined : setLocalCollapsed);
  }, [canFold, registry, sectionId, defaultCollapsed, remember]);

  useEffect(() => {
    if (!domId || !canFold) return undefined;
    const openIfTargeted = () => {
      if (window.location.hash === `#${domId}`) setCollapsed(false);
    };
    openIfTargeted();
    window.addEventListener('hashchange', openIfTargeted);
    return () => window.removeEventListener('hashchange', openIfTargeted);
  }, [domId, canFold, setCollapsed]);

  const Heading: ElementType = level === 3 ? 'h3' : 'h2';
  const hasHeader = Boolean(title || actions || description);
  const titleContent = (
    <>
      {Icon && <Icon aria-hidden="true" className="size-3.5 shrink-0 text-[var(--eh-ink)]" />}
      <span className="min-w-0 wrap-anywhere">{title}</span>
      {count !== undefined && (
        <span className="erp-section__count shrink-0 rounded-full px-1.5 text-[12px] leading-4 font-medium tabular-nums">
          <span className="sr-only">(</span>
          {formatCount(count)}
          <span className="sr-only">)</span>
        </span>
      )}
    </>
  );

  return (
    <section
      {...dataAttributes}
      id={domId}
      aria-labelledby={landmark && title ? headingId : undefined}
      data-erp-hue={hue}
      data-folded={folded || undefined}
      data-flush={flush || undefined}
      className={cn(
        flush
          ? 'erp-section erp-section--flush border-t border-edge first:border-t-0'
          : 'erp-panel erp-section rounded-[var(--erp-section-radius)] border border-edge bg-panel shadow-[var(--card-shadow,none)]',
        className,
      )}
    >
      {hasHeader && (
        <header
          className={cn(
            'erp-section__head flex flex-wrap items-center gap-x-3 gap-y-1.5 px-3 py-1.5',
            !flush && 'rounded-t-[var(--erp-section-radius)]',
            !folded && 'border-b border-edge',
            folded && !flush && 'rounded-b-[var(--erp-section-radius)]',
          )}
        >
          <div className="min-w-[min(12rem,100%)] flex-1">
            {title && (
              <Heading id={headingId} className={cn(chromeText.sm, 'm-0 font-semibold text-ink')}>
                {canFold ? (
                  <button
                    tabIndex={0}
                    type="button"
                    aria-expanded={!folded}
                    aria-controls={folded ? undefined : bodyId}
                    onClick={() => setCollapsed(!collapsed)}
                    className={cn(
                      focusRing,
                      'group -mx-1 flex max-w-full items-center gap-1.5 rounded-sm px-1 text-start hover:text-[var(--eh-ink)]',
                    )}
                  >
                    <ChevronRightIcon
                      aria-hidden="true"
                      className={cn(
                        'erp-section__chevron size-3.5 shrink-0 text-ink3 transition-transform motion-reduce:transition-none rtl:-scale-x-100',
                        !folded && 'rotate-90 rtl:-rotate-90',
                      )}
                    />
                    {titleContent}
                  </button>
                ) : (
                  <span className="inline-flex min-w-0 items-center gap-1.5">{titleContent}</span>
                )}
              </Heading>
            )}
            {description && (!folded || keepDescription) && (
              <p className={cn(chromeText.xs, 'mt-0.5 text-ink3', canFold && 'ps-5')}>
                {description}
              </p>
            )}
          </div>
          {actions && (
            <div className="erp-section__actions ms-auto flex max-w-full min-w-0 flex-wrap items-center justify-end gap-1.5">
              {actions}
            </div>
          )}
        </header>
      )}
      {!folded && (
        <div
          id={bodyId}
          data-padded={padded || undefined}
          className={cn(
            'erp-section__body',
            padded && 'p-[var(--erp-panel-pad,0.75rem)]',
            stack && 'erp-stack',
            stack === 'tight' && 'erp-stack--tight',
            bodyClassName,
          )}
        >
          {(isolate ?? Boolean(title)) ? (
            <PanelBoundary
              what={typeof title === 'string' ? title : undefined}
              resetKeys={resetKeys}
              bare
            >
              {children}
            </PanelBoundary>
          ) : (
            children
          )}
        </div>
      )}
    </section>
  );
}

const reducedMotion = () =>
  typeof window.matchMedia === 'function' &&
  window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Opens a folded section on this screen by id (for "jump to" links and settings
 * search). Pass the section's `domId` to also scroll it into view once open.
 */
export function useExpandSection(): (id: string, scrollTo?: string) => void {
  const screenKey = useScreenKey();
  const { prefs } = usePageKitHost();
  const registry = useContext(SectionRegistryContext);
  return useCallback(
    (id: string, scrollTo?: string) => {
      const section = registry?.snapshot().find((entry) => entry.id === id) ?? {
        id,
        defaultCollapsed: true,
      };
      if (section.setFolded) section.setFolded(false);
      else {
        prefs.setScreenPref(screenKey, sectionPrefKey(id), sectionFoldValue(section, false));
      }
      if (!scrollTo) return;
      requestAnimationFrame(() =>
        document.getElementById(scrollTo)?.scrollIntoView({
          block: 'start',
          behavior: reducedMotion() ? 'auto' : 'smooth',
        }),
      );
    },
    [screenKey, registry, prefs],
  );
}
