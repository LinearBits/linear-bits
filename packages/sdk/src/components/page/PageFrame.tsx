import { useId, useState } from 'react';
import { InfoIcon } from 'lucide-react';
import { useModuleScreen } from '../screen';
import { WorkspacePageHeader } from '@linearbits/design/ui/WorkspacePageHeader';
import { cn, focusRing } from './base';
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
      <WorkspacePageHeader
        id={titleId}
        className="erp-page__header"
        icon={TileIcon && <TileIcon />}
        eyebrow={eyebrow}
        title={title}
        titleAccessory={
          description && (
            <button
              tabIndex={0}
              type="button"
              aria-pressed={showLedes}
              aria-label={showLedes ? 'Hide page description' : 'Show page description'}
              title={showLedes ? 'Hide page description' : description}
              onClick={() => prefs.setFlag('showLedes', !showLedes)}
              className={cn(
                focusRing,
                'grid size-5 shrink-0 place-items-center self-center rounded-md text-ink3 transition-colors hover:bg-panel2 hover:text-ink pointer-coarse:size-11',
              )}
            >
              <InfoIcon aria-hidden="true" className="size-3.5" />
            </button>
          )
        }
        subtitle={showLedes ? description : undefined}
        actions={actions}
      />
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
