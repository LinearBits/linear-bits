import { ChevronDownIcon } from 'lucide-react';
import type { ReactNode } from 'react';

/**
 * A labelled hide/show group.
 *
 * Native `<details>`, so the summary is focusable, Enter/Space toggles for
 * free, and the expanded state is implicit — no invented `role="region"`, no
 * hand-maintained `aria-expanded`, no `aria-controls` to drift. Adding any of
 * those to a `<details>` is how these go wrong.
 *
 * CLOSED IS NOT INFORMATION-FREE. `census` is a one-line summary of what is
 * inside, so closing a drawer costs chrome, not signal. It must be computed by
 * the HOST from data the host already holds — never by a child — because the
 * deck inside is not mounted until first open and could not report anything.
 *
 * No due-derived number may appear in a census: `useDashboardAggregates` puts
 * the three-state memorization gate at the data seam, and a host-built string
 * is exactly where someone would reach past it.
 */
export function LearnDrawer({
  id,
  title,
  census,
  open,
  onToggle,
  onIntent,
  children,
}: {
  readonly id: string;
  readonly title: string;
  readonly census: string;
  readonly open: boolean;
  readonly onToggle: (open: boolean) => void;
  /** Pointer or focus reached the summary: the host can warm the deck's chunk. */
  readonly onIntent?: () => void;
  readonly children: ReactNode;
}) {
  return (
    <details
      className="lw-drawer"
      data-drawer={id}
      open={open}
      // The UA flips `open` before React re-renders, so the toggle event is the
      // only correct source of truth — a click handler on the summary would
      // read the pre-toggle state.
      onToggle={(event) => onToggle(event.currentTarget.open)}
    >
      <summary className="lw-drawer__summary" onPointerEnter={onIntent} onFocus={onIntent}>
        <span className="lw-drawer__title">{title}</span>
        {/* Part of the summary's accessible name on purpose: the census IS the
            point of a closed drawer, so it must be read out, not hidden. */}
        <span className="lw-drawer__census">{census}</span>
        <ChevronDownIcon aria-hidden="true" className="lw-drawer__chevron" />
      </summary>
      <div className="lw-drawer__deck">{children}</div>
    </details>
  );
}
