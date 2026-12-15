import type { ReactNode } from 'react';
import type { ScratchViewKey } from '@/store/persistence/scratchViews';
import { SCRATCH_VIEW_META } from './scratchViewMeta';

/**
 * The shell every library view shares inside a scratch pane: a heading row,
 * an optional toolbar, and a body that scrolls on its own so the pane keeps
 * its height.
 */
export function ScratchViewFrame({
  view,
  regionLabel,
  hint,
  toolbar,
  sensitive = false,
  children,
}: {
  view: ScratchViewKey;
  /** The region's accessible name; defaults to the view's label. */
  regionLabel?: string | undefined;
  /** Replaces the view's one-line description (a live count, say). */
  hint?: string | undefined;
  toolbar?: ReactNode;
  /** The learner's own writing: kept out of session replay. */
  sensitive?: boolean;
  children: ReactNode;
}) {
  const meta = SCRATCH_VIEW_META[view];
  const Icon = meta.icon;
  return (
    <section
      className={`scratch-view scratch-view--${view}${sensitive ? ' ph-no-capture' : ''}`}
      aria-label={regionLabel ?? meta.label}
      {...(sensitive ? { 'data-analytics-sensitive': 'true' } : {})}
    >
      <header className="scratch-view__head">
        <span className="scratch-view__title" role="heading" aria-level={2}>
          <Icon aria-hidden="true" /> {meta.label}
        </span>
        <span className="scratch-view__hint">{hint ?? meta.hint}</span>
      </header>
      {toolbar ? <div className="scratch-view__toolbar">{toolbar}</div> : null}
      <div className="scratch-view__body">{children}</div>
    </section>
  );
}
