import { useEffect, useState } from 'react';
import { isNotebookLessonIdHint, itemKindHint } from '@/content/itemKindHint';
import { isNotebookSkinLesson } from '@/lib/content/notebookSkin';
import type { AppRuntime } from '@/lib/runtime/appRuntimeTypes';
import { currentAppRuntime } from '@/lib/runtime/currentAppRuntime';
import type { ItemKind } from '@/content/types';

/**
 * Each variant is the loaded page's own shape. The route loader and the
 * surface loaders inside it (hub pages, lesson bodies, the problem book) paint
 * the same variant, so a page fills in place instead of swapping layouts.
 */
export type RouteFallbackVariant =
  'library' | 'studio' | 'lesson' | 'checkpoint' | 'dashboard' | 'plans' | 'page';

const VARIANT_LABELS: Record<RouteFallbackVariant, string> = {
  library: 'Preparing the Library',
  studio: 'Preparing the Studio notebook',
  lesson: 'Preparing the lesson',
  checkpoint: 'Preparing the checkpoint',
  dashboard: 'Preparing My Learning',
  plans: 'Preparing Practice',
  page: 'Loading page',
};

/** Problems and notebook lessons are two-page spreads; other lessons have a rail. */
export function routeFallbackVariantForItem(
  item: { id: string; kind: ItemKind },
  runtime: AppRuntime = currentAppRuntime(),
) {
  if (item.kind === 'quiz') return 'checkpoint' as const;
  if (item.kind === 'problem') return 'studio' as const;
  // Every lesson is a notebook book unless the `notebook_skin` switch is off.
  if (isNotebookLessonIdHint(item.id) && isNotebookSkinLesson(item.id, runtime))
    return 'studio' as const;
  return 'lesson' as const;
}

export function routeFallbackVariantFromLocation(
  pathname: string,
  search = '',
  runtime: AppRuntime = currentAppRuntime(),
): RouteFallbackVariant {
  const path = pathname.replace(/\/+$/, '') || '/';
  if (path === '/learn') return 'dashboard';
  if (path === '/learn/plans' || path === '/plans') return 'plans';
  if (
    path === '/workspace' ||
    path.startsWith('/workspace/') ||
    path === '/learn/studio' ||
    path.startsWith('/learn/studio/')
  ) {
    const params = new URLSearchParams(search);
    const itemId = params.get('item')?.trim();
    // The catalog has not loaded yet, so the id stands in for the item's kind.
    if (itemId)
      return routeFallbackVariantForItem({ id: itemId, kind: itemKindHint(itemId) }, runtime);
    return params.get('focus') === 'problem' ? 'studio' : 'library';
  }
  return 'page';
}

function Lines({ count }: { count: number }) {
  return (
    <>
      {Array.from({ length: count }, (_, index) => (
        <span className="route-shell-skeleton__line" key={index} />
      ))}
    </>
  );
}

function Tiles({ count, className = '' }: { count: number; className?: string }) {
  return (
    <div className={`route-shell-skeleton__tiles ${className}`.trim()}>
      {Array.from({ length: count }, (_, index) => (
        <span className="route-shell-skeleton__tile" key={index} />
      ))}
    </div>
  );
}

function Chips() {
  return (
    <div className="route-shell-skeleton__chips">
      <span />
      <span />
      <span />
    </div>
  );
}

function LibraryRouteSkeleton() {
  return (
    <div className="route-shell-skeleton__library" aria-hidden="true">
      <div className="route-shell-skeleton__library-head">
        <span className="route-shell-skeleton__line route-shell-skeleton__line--title" />
        <span className="route-shell-skeleton__line route-shell-skeleton__line--copy" />
      </div>
      <div className="route-shell-skeleton__filters">
        <span />
        <span />
        <span />
      </div>
      <div className="route-shell-skeleton__grid">
        {Array.from({ length: 8 }, (_, index) => (
          <div className="route-shell-skeleton__card" key={index}>
            <span className="route-shell-skeleton__card-art" />
            <span className="route-shell-skeleton__line route-shell-skeleton__line--card" />
            <span className="route-shell-skeleton__line route-shell-skeleton__line--short" />
          </div>
        ))}
      </div>
    </div>
  );
}

function StudioBar() {
  return (
    <div className="route-shell-skeleton__studio-bar">
      <span />
      <span />
      <span />
    </div>
  );
}

/** The problem book: crumb bar, masthead, brief page | study page. */
function StudioRouteSkeleton() {
  return (
    <div className="route-shell-skeleton__studio" aria-hidden="true">
      <StudioBar />
      <div className="route-shell-skeleton__notebook">
        <div className="route-shell-skeleton__notebook-masthead">
          <span className="route-shell-skeleton__line route-shell-skeleton__line--heading" />
          <Chips />
        </div>
        <div className="route-shell-skeleton__notebook-page">
          <Lines count={7} />
        </div>
        <div className="route-shell-skeleton__notebook-page">
          <Chips />
          <span className="route-shell-skeleton__figure" />
          <div className="route-shell-skeleton__code">
            <span />
            <span />
            <span />
            <span />
          </div>
        </div>
      </div>
    </div>
  );
}

/** A reading lesson's page: the body column beside its guide rail. */
export function LessonPageSkeleton() {
  return (
    <div className="route-shell-skeleton__lesson" aria-hidden="true">
      <div className="route-shell-skeleton__lesson-main">
        <span className="route-shell-skeleton__line route-shell-skeleton__line--heading" />
        <span className="route-shell-skeleton__line route-shell-skeleton__line--copy" />
        <span className="route-shell-skeleton__box" />
        <Lines count={6} />
      </div>
      <div className="route-shell-skeleton__lesson-rail">
        <span className="route-shell-skeleton__box" />
        <Lines count={3} />
      </div>
    </div>
  );
}

/** A notebook lesson's two pages, without the problem book's masthead row. */
export function NotebookLessonPageSkeleton() {
  return (
    <div className="route-shell-skeleton__notebook route-shell-skeleton__notebook--lesson">
      <div className="route-shell-skeleton__notebook-page" aria-hidden="true">
        <span className="route-shell-skeleton__line route-shell-skeleton__line--heading" />
        <Chips />
        <span className="route-shell-skeleton__box" />
        <Lines count={5} />
      </div>
      <div className="route-shell-skeleton__notebook-page" aria-hidden="true">
        <Lines count={3} />
        <div className="route-shell-skeleton__code">
          <span />
          <span />
          <span />
          <span />
        </div>
        <Tiles count={3} />
      </div>
    </div>
  );
}

function LessonRouteSkeleton() {
  return (
    <div className="route-shell-skeleton__studio" aria-hidden="true">
      <StudioBar />
      <div className="route-shell-skeleton__lesson-book">
        <LessonPageSkeleton />
      </div>
    </div>
  );
}

/** A checkpoint: its summary card beside the question card. */
function CheckpointRouteSkeleton() {
  return (
    <div className="route-shell-skeleton__checkpoint" aria-hidden="true">
      <div className="route-shell-skeleton__checkpoint-side">
        <span className="route-shell-skeleton__line route-shell-skeleton__line--heading" />
        <span className="route-shell-skeleton__line route-shell-skeleton__line--copy" />
        <Chips />
        <Lines count={2} />
      </div>
      <div className="route-shell-skeleton__checkpoint-question">
        <span className="route-shell-skeleton__line route-shell-skeleton__line--heading" />
        {Array.from({ length: 4 }, (_, index) => (
          <span className="route-shell-skeleton__option" key={index} />
        ))}
      </div>
    </div>
  );
}

/** My Learning: header, the open-tools row, then the widget deck. */
function DashboardRouteSkeleton() {
  return (
    <div className="route-shell-skeleton__dashboard" aria-hidden="true">
      <div className="route-shell-skeleton__library-head">
        <span className="route-shell-skeleton__line route-shell-skeleton__line--title" />
        <span className="route-shell-skeleton__line route-shell-skeleton__line--copy" />
      </div>
      <Tiles count={3} />
      <div className="route-shell-skeleton__band">
        <span className="route-shell-skeleton__line route-shell-skeleton__line--copy" />
        <Tiles count={6} className="route-shell-skeleton__tiles--tall" />
      </div>
    </div>
  );
}

/** Practice: header with stats, plan cards beside the daily-training panel. */
function PlansRouteSkeleton() {
  return (
    <div className="route-shell-skeleton__plans" aria-hidden="true">
      <div className="route-shell-skeleton__plans-head">
        <div className="route-shell-skeleton__library-head">
          <span className="route-shell-skeleton__line route-shell-skeleton__line--title" />
          <span className="route-shell-skeleton__line route-shell-skeleton__line--copy" />
        </div>
        <Chips />
      </div>
      <div className="route-shell-skeleton__plans-body">
        <Tiles count={6} className="route-shell-skeleton__tiles--tall" />
        <span className="route-shell-skeleton__box route-shell-skeleton__box--panel" />
      </div>
    </div>
  );
}

export function RouteFallback({
  variant,
  label,
}: {
  variant?: RouteFallbackVariant;
  label?: string;
} = {}) {
  const pathname = typeof location === 'undefined' ? '' : location.pathname;
  const search = typeof location === 'undefined' ? '' : location.search;
  const resolvedVariant = variant ?? routeFallbackVariantFromLocation(pathname, search);
  const [stalled, setStalled] = useState(false);
  useEffect(() => {
    const id = window.setTimeout(() => setStalled(true), 8000);
    return () => window.clearTimeout(id);
  }, []);
  return (
    <div
      className={`route-shell-skeleton route-shell-skeleton--${resolvedVariant}`}
      role="status"
      aria-busy="true"
      aria-label={label ?? VARIANT_LABELS[resolvedVariant]}
      data-route-skeleton={resolvedVariant}
    >
      {resolvedVariant === 'library' ? <LibraryRouteSkeleton /> : null}
      {resolvedVariant === 'studio' ? <StudioRouteSkeleton /> : null}
      {resolvedVariant === 'lesson' ? <LessonRouteSkeleton /> : null}
      {resolvedVariant === 'checkpoint' ? <CheckpointRouteSkeleton /> : null}
      {resolvedVariant === 'dashboard' ? <DashboardRouteSkeleton /> : null}
      {resolvedVariant === 'plans' ? <PlansRouteSkeleton /> : null}
      {resolvedVariant === 'page' ? (
        <div className="route-shell-skeleton__page" aria-hidden="true">
          <span className="route-shell-skeleton__line route-shell-skeleton__line--heading" />
          <span className="route-shell-skeleton__line route-shell-skeleton__line--copy" />
        </div>
      ) : null}
      {stalled ? (
        <div className="mt-4 flex justify-center">
          <button
            tabIndex={0}
            type="button"
            onClick={() => window.location.reload()}
            className="rounded-xl border border-edge bg-panel2/80 px-3 py-1.5 text-xs font-medium text-ink2 transition hover:border-accent/40 hover:text-ink"
          >
            Taking longer than usual? Reload page
          </button>
        </div>
      ) : null}
    </div>
  );
}
