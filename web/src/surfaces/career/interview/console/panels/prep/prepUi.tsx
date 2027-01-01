/**
 * Shared chrome for prep section panels: the status-lamp header row, the
 * scrollable body, and the semantic keyboard flow (Enter advances to the next
 * section regardless of where cards were dragged).
 */
import {
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
  type RefObject,
} from 'react';
import type { LucideIcon } from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { studioChrome } from '@/shell/studioChrome';
import { useScrollCue } from '../../useScrollCue';

/** Canonical setup sequence — drives seeding order, tab flow, and Enter-advance. */
const PREP_SECTION_ORDER = [
  'prep-brief',
  'prep-loop',
  'prep-agenda',
  'prep-questions',
  'prep-defaults',
] as const;

export type PrepSectionKind = (typeof PREP_SECTION_ORDER)[number];

const FOCUSABLE = ['input', 'textarea', 'select', 'button'] as const;

/** First focusable control inside a prep section card (scoped per selector). */
function prepSectionFocusable(kind: string): HTMLElement | null {
  return document.querySelector<HTMLElement>(
    FOCUSABLE.map((tag) => `[data-prep-section="${kind}"] ${tag}:not([disabled])`).join(', '),
  );
}

/** Focus the first focusable control inside a prep section card. */
export function focusPrepSection(kind: string): void {
  if (typeof document === 'undefined') return;
  prepSectionFocusable(kind)?.focus();
}

/**
 * Focus with verification — the first second of the prep board re-docks the
 * grid several times and each commit can blow the focus away. Retries until
 * focus sticks, but backs off the moment the user focuses a field themselves.
 */
export function focusPrepSectionWithRetry(kind: string, tries = 20): void {
  if (typeof document === 'undefined') return;
  const attempt = (left: number) => {
    const active = document.activeElement;
    const userIsTyping =
      !!active &&
      ['INPUT', 'TEXTAREA', 'SELECT'].includes(active.tagName) &&
      !active.closest(`[data-prep-section="${kind}"]`);
    if (userIsTyping) return;
    focusPrepSection(kind);
    if (left <= 0) return;
    window.setTimeout(() => {
      const now = document.activeElement;
      if (!now || !now.closest(`[data-prep-section="${kind}"]`)) attempt(left - 1);
    }, 500);
  };
  attempt(tries);
}

function advanceFromSection(kind: PrepSectionKind): void {
  const index = PREP_SECTION_ORDER.indexOf(kind);
  const next = PREP_SECTION_ORDER[index + 1];
  if (next) focusPrepSection(next);
}

export interface PrepLamp {
  done: boolean;
  /** Named missing item while incomplete; a compact summary once done. */
  hint: string;
}

export function PrepPanelShell({
  kind,
  lamp,
  badge,
  children,
}: {
  kind: PrepSectionKind;
  lamp: PrepLamp;
  /** Right-aligned header extras (Auto/Edited badges, Review chip…). */
  badge?: ReactNode;
  children: ReactNode;
}) {
  const scrollRef = useRef<HTMLDivElement>(null);
  useScrollCue(scrollRef);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    if (event.key !== 'Enter' || event.shiftKey || event.metaKey || event.ctrlKey) return;
    const target = event.target as HTMLElement;
    if (target.tagName !== 'INPUT') return;
    event.preventDefault();
    // Merged cards nest their sections: advance from the one being typed in.
    const section = target.closest<HTMLElement>('[data-prep-section]')?.dataset.prepSection;
    advanceFromSection(
      PREP_SECTION_ORDER.includes(section as PrepSectionKind) ? (section as PrepSectionKind) : kind,
    );
  };

  return (
    <div
      data-prep-section={kind}
      onKeyDown={onKeyDown}
      className="prep-panel flex h-full min-h-0 flex-col gap-2"
    >
      <div className="flex shrink-0 items-center gap-1.5">
        <span
          aria-hidden
          className={cn(
            'h-1.5 w-1.5 shrink-0 rounded-full',
            lamp.done ? 'bg-good' : 'bg-warn animate-pulse',
          )}
        />
        <span
          role="status"
          className={cn(
            'min-w-0 flex-1 truncate',
            lamp.done ? 'text-muted-foreground' : 'font-medium text-warn',
            chromeText.xs,
          )}
        >
          {lamp.hint}
        </span>
        {badge}
      </div>
      <div
        ref={scrollRef}
        className="nowheel flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto pr-0.5"
      >
        {children}
      </div>
    </div>
  );
}

/**
 * One section of a merged prep card: an icon + title rule, optional meta and
 * header actions, then the section's controls. `data-prep-section` keeps
 * deep links and Enter-advance landing on the right block.
 */
export function PrepSection({
  kind,
  icon: Icon,
  title,
  meta,
  actions,
  hideTitle = false,
  className,
  children,
}: {
  kind: PrepSectionKind;
  icon: LucideIcon;
  title: string;
  meta?: ReactNode;
  actions?: ReactNode;
  /** A tab already names the section — keep only its meta and actions. */
  hideTitle?: boolean;
  className?: string;
  children: ReactNode;
}) {
  return (
    <section
      data-prep-section={kind}
      aria-label={title}
      className={cn('prep-section flex min-w-0 flex-col gap-2', className)}
    >
      <header className="prep-section__head flex min-h-6 items-center gap-1.5">
        {hideTitle ? null : (
          <>
            <span className="prep-section__icon grid size-5 shrink-0 place-items-center rounded-md">
              <Icon className="h-3 w-3" aria-hidden />
            </span>
            <span className={cn('shrink-0 font-semibold text-ink', chromeText.xs)}>{title}</span>
          </>
        )}
        {meta ? (
          <span className={cn('min-w-0 flex-1 truncate text-muted-foreground', chromeText['2xs'])}>
            {meta}
          </span>
        ) : (
          <span className="flex-1" />
        )}
        {actions}
      </header>
      {children}
    </section>
  );
}

/** Live content-box width of an element — merged cards switch layout on it. */
export function useElementWidth(ref: RefObject<HTMLElement | null>): number {
  const [width, setWidth] = useState(0);
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const measure = () => setWidth(Math.round(el.getBoundingClientRect().width));
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref]);
  return width;
}

/** Small label above a prep input — the studio's one field-label voice. */
export function PrepFieldLabel({ children }: { children: ReactNode }) {
  return <span className={studioChrome.fieldLabel}>{children}</span>;
}

/** Auto / Edited badge + the detach / re-sync action for derived cards. */
export function DerivedBadge({
  detached,
  onDetach,
  onResync,
  detachLabel = 'Detach & edit',
}: {
  detached: boolean;
  onDetach: () => void;
  onResync: () => void;
  detachLabel?: string;
}) {
  return (
    <span className="flex shrink-0 items-center gap-1">
      <span
        className={cn(
          'rounded-full border px-1.5 py-0.5 font-semibold uppercase tracking-wide',
          detached
            ? 'border-border-brand bg-accentbg studio-accent-ink'
            : 'border-border bg-muted text-muted-foreground',
          chromeText['2xs'],
        )}
      >
        {detached ? 'Edited' : 'Auto'}
      </span>
      <Tooltip
        label={
          detached
            ? 'Discard edits and follow duration + focus again'
            : 'Fork this generated content so you can edit it'
        }
      >
        <button
          tabIndex={0}
          type="button"
          onClick={detached ? onResync : onDetach}
          aria-label={
            detached
              ? 'Re-sync to Auto — discard edits and follow duration + focus again'
              : `${detachLabel} — fork this generated content so you can edit it`
          }
          className={cn(
            'rounded-md px-1.5 py-0.5 font-medium text-muted-foreground transition-colors hover:bg-muted hover:text-ink',
            chromeText['2xs'],
          )}
        >
          {detached ? 'Re-sync to Auto' : detachLabel}
        </button>
      </Tooltip>
    </span>
  );
}
