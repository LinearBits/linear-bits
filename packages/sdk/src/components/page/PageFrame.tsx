import { useId, useState } from 'react';
import { Info } from 'lucide-react';
import { useModuleScreen } from '../screen';
import { chromeText, cn, focusRing } from './base';
import {
  createSectionRegistry,
  PageSection,
  SectionRegistryProvider,
  type PageSectionProps,
} from './PageKitSection';
import { usePageKitHost, usePagePrefs, type PageFrameProps } from './pagePrefs';

/** The frame drawn when the host gives none: a compact header over a scrolling body. */
function DefaultPageFrame({
  icon: Icon,
  eyebrow,
  title,
  description,
  actions,
  children,
  bodyClassName,
  fill = false,
}: PageFrameProps) {
  const titleId = useId();
  const ledeId = useId();
  const screen = useModuleScreen();
  const { prefs } = usePageKitHost();
  const { showLedes } = usePagePrefs();
  const [registry] = useState(createSectionRegistry);
  const TileIcon = Icon ?? screen?.icon;
  return (
    <section
      className="erp-page flex min-h-0 min-w-0 flex-1 flex-col"
      aria-labelledby={titleId}
      data-width={fill ? 'full' : undefined}
    >
      <header className="erp-page__header flex flex-wrap items-center justify-between gap-3 border-b border-edge px-4 py-3">
        <div className="erp-page__identity flex min-w-0 items-center gap-3">
          {TileIcon && (
            <span
              aria-hidden="true"
              className="erp-page__icon erp-chip grid size-9 place-items-center rounded-lg bg-panel2"
            >
              <TileIcon className="size-4" />
            </span>
          )}
          <div className="min-w-0">
            {eyebrow && (
              <p className={cn(chromeText.xs, 'erp-page__eyebrow truncate text-ink3')}>{eyebrow}</p>
            )}
            <div className="flex items-center gap-1.5">
              <h1 id={titleId} className="erp-page__title font-semibold tracking-tight text-ink">
                {title}
              </h1>
              {description && (
                <button
                  type="button"
                  aria-pressed={showLedes}
                  aria-controls={showLedes ? ledeId : undefined}
                  aria-label={showLedes ? 'Hide page description' : 'Show page description'}
                  title={showLedes ? 'Hide page description' : description}
                  onClick={() => prefs.setFlag('showLedes', !showLedes)}
                  className={cn(
                    focusRing,
                    'grid size-5 shrink-0 place-items-center rounded-md text-ink3 transition-colors hover:bg-panel2 hover:text-ink pointer-coarse:size-11',
                  )}
                >
                  <Info aria-hidden="true" className="size-3.5" />
                </button>
              )}
            </div>
            {description && showLedes && (
              <p
                id={ledeId}
                className={cn(
                  chromeText.xs,
                  'erp-page__lede mt-0.5 line-clamp-2 max-w-[65ch] text-ink3',
                )}
              >
                {description}
              </p>
            )}
          </div>
        </div>
        {actions && <div className="erp-page__actions flex items-center gap-2">{actions}</div>}
      </header>
      <div
        className={cn(
          'erp-page__body min-h-0 min-w-0 flex-1',
          fill ? 'erp-page__body--fill flex flex-col overflow-hidden' : 'overflow-y-auto py-3',
          bodyClassName,
        )}
      >
        <SectionRegistryProvider value={registry}>{children}</SectionRegistryProvider>
      </div>
    </section>
  );
}

/**
 * The frame a module screen draws itself in: one header (module tile, title,
 * lede, actions) over a body. Inside a host that supplies its own frame (the
 * ERP shell adds breadcrumbs, density, view options and pinning) that frame is
 * drawn instead.
 */
export function PageFrame(props: PageFrameProps) {
  const { Frame } = usePageKitHost();
  return Frame ? <Frame {...props} /> : <DefaultPageFrame {...props} />;
}

/**
 * A titled panel inside a page body. A titled panel folds away like a
 * `PageSection` (remembered per screen); pass `collapsible={false}` to keep it open.
 */
export function PagePanel({
  title,
  collapsible = true,
  ...rest
}: Omit<PageSectionProps, 'title'> & { readonly title?: string | undefined }) {
  return <PageSection title={title} collapsible={collapsible} {...rest} />;
}
