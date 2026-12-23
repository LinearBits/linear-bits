import { useId, useState, type ReactNode } from 'react';
import { ChevronDownIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';

function readWidgetFold(id: string): boolean {
  try {
    return typeof window !== 'undefined' && window.localStorage.getItem(`lb:lw-fold:${id}`) === '1';
  } catch {
    return false;
  }
}

interface LearnWidgetBase {
  /** Becomes the `.lw--{id}` placement hook and, by default, the DOM id prefix. */
  id: string;
  /** Right-aligned reading beside the title. One short mono string. */
  stat?: ReactNode;
  /** Trailing control in the head — always a drill-down, never a detour. */
  action?: ReactNode;
  /** Provenance mark beside the title (e.g. the ML badge), outside the heading text. */
  badge?: ReactNode;
  /** Emits the two privacy attributes in one place instead of three. */
  sensitive?: boolean;
  /** Extra class names for callers that keep a legacy namespace (e.g. `learn-cert`). */
  className?: string;
  /** Attribute bag for placement variants such as `data-diploma`. */
  dataAttrs?: Record<string, string | undefined>;
  /** DOM id, for the surfaces something else scrolls to. */
  domId?: string;
  /**
   * Programmatic focus target. A control that only scrolls leaves a keyboard
   * user's focus behind on the control, so anything scrolled to needs
   * `tabIndex={-1}` to receive focus without joining the tab order.
   */
  focusable?: boolean;
  /** Allow the learner to collapse the widget body persistently (default true when titled). */
  collapsible?: boolean;
}

/**
 * A widget with no body MUST teach, in one line, what will appear there.
 * `children` is the discriminant, so the board's zero-data rule is a compile
 * error rather than a review convention: omit both and the call does not type.
 */
type LearnWidgetBody =
  { children: ReactNode; teach?: string } | { children?: undefined; teach: string };

type LearnWidgetHeading =
  | { title: string; headingHidden?: false }
  /** No heading at all — the resolved+locked Reviews state must expose none. */
  | { title: string; headingHidden: true };

type LearnWidgetProps = LearnWidgetBase & LearnWidgetBody & LearnWidgetHeading;

/**
 * The one widget shell. Every box on My Learning is this: a titled section
 * with one head row (title · stat · action · fold toggle), one body, and at
 * most one teaching line.
 *
 * The shell NEVER wraps a child conditionally — a widget that should not
 * exist must not be rendered by its host, so an absent widget leaves the grid
 * entirely and later rows move up. That keeps `container.firstChild === null`
 * true for every self-hiding panel.
 */
export function LearnWidget({
  id,
  title,
  stat,
  action,
  badge,
  teach,
  sensitive,
  headingHidden,
  className,
  dataAttrs,
  domId,
  focusable,
  collapsible = true,
  children,
}: LearnWidgetProps) {
  const headingId = useId();
  const bodyId = useId();
  const canFold = collapsible && !headingHidden && children != null;
  const [folded, setFolded] = useState<boolean>(() => (canFold ? readWidgetFold(id) : false));
  const toggleFold = () => {
    const next = !folded;
    setFolded(next);
    try {
      window.localStorage.setItem(`lb:lw-fold:${id}`, next ? '1' : '0');
    } catch {
      // Ignore storage errors
    }
  };

  return (
    <section
      {...(domId ? { id: domId } : {})}
      {...(focusable ? { tabIndex: -1 } : {})}
      data-folded={canFold && folded ? 'true' : undefined}
      className={cn(
        'lw bg-surface-100 border-border-default',
        `lw--${id}`,
        sensitive && 'ph-no-capture',
        className,
      )}
      {...(headingHidden ? { 'aria-label': title } : { 'aria-labelledby': headingId })}
      {...(sensitive ? { 'data-analytics-sensitive': 'true' } : {})}
      {...dataAttrs}
    >
      {headingHidden ? null : (
        <div className="lw__head">
          <h2 id={headingId} className="lw__title heading-default">
            {title}
          </h2>
          {badge ?? null}
          {stat != null ? <span className="lw__stat">{stat}</span> : null}
          {action ? <span className="lw__action">{action}</span> : null}
          {canFold ? (
            <button
              tabIndex={0}
              type="button"
              onClick={toggleFold}
              aria-expanded={!folded}
              aria-controls={folded ? undefined : bodyId}
              aria-label={folded ? `Expand ${title}` : `Collapse ${title}`}
              title={folded ? `Expand ${title}` : `Collapse ${title}`}
              className={cn(
                'grid size-6 shrink-0 place-items-center rounded-md text-ink3 transition-colors hover:bg-panel2 hover:text-ink focus-visible:outline-2 focus-visible:outline-accent pointer-coarse:size-11',
                stat == null && !action && 'ms-auto',
              )}
            >
              <ChevronDownIcon
                className={cn(
                  'size-3.5 transition-transform duration-150 motion-reduce:transition-none',
                  folded && '-rotate-90',
                )}
                aria-hidden="true"
              />
            </button>
          ) : null}
        </div>
      )}
      {children != null && (!canFold || !folded) ? (
        <div id={canFold ? bodyId : undefined} className="lw__body">
          {children}
        </div>
      ) : null}
      {teach && (!canFold || !folded) ? <p className="lw__teach">{teach}</p> : null}
    </section>
  );
}
