import { lazy, memo, Suspense, type ReactNode } from 'react';
import { HeaderStepSlot, ProblemPagerSlot } from '@/components/shared/surfaceSlots';
import { problemContentIdForItem } from '@/lib/content/itemAliases';
import { useAnimationVariant } from '@/shell/animationVariantContext';
import { useCanvasStatic } from './CanvasContext';
import { CanvasToolbar, UnifiedRightSidebar } from './ui';

// The stage re-renders on every drag/resize pointermove (`nodes` changes identity
// per frame). The sidebar reads its own contexts/stores, so memo lets those
// frames stop here instead of reconciling it.
const MemoUnifiedRightSidebar = memo(UnifiedRightSidebar);

const VariantSwitcher = lazy(() =>
  import('@/shell/VariantSwitcher').then((m) => ({ default: m.VariantSwitcher })),
);

interface CanvasStageChromeProps {
  consoleMode: boolean;
  lock: boolean;
  /** The visualize-mode inspector sidebar to the right of the board. */
  showRightSidebar: boolean;
  onToggleLock: () => void;
  onTidy: () => void;
  /** The board itself. */
  children: ReactNode;
}

/** The problem header and the visualize sidebar around the board. */
export function CanvasStageChrome({
  consoleMode,
  lock,
  showRightSidebar,
  onToggleLock,
  onTidy,
  children,
}: CanvasStageChromeProps) {
  const canvasHeader = showRightSidebar && !consoleMode;
  return (
    <div className="flex h-full min-h-0 w-full flex-col">
      {canvasHeader ? (
        <ProblemCanvasHeader lock={lock} onToggleLock={onToggleLock} onTidy={onTidy} />
      ) : null}
      <div className="relative flex min-h-0 min-w-0 flex-1">
        <div className="relative flex min-h-0 min-w-0 flex-1 flex-col">
          <div className="relative flex min-h-0 min-w-0 flex-1">
            {children}
            {canvasHeader ? null : (
              <div className="pointer-events-none absolute right-3 top-3 z-20">
                <CanvasVariantSwitcher surface="floating" />
              </div>
            )}
          </div>
        </div>
        {showRightSidebar && !canvasHeader && (
          <MemoUnifiedRightSidebar locked={lock} onToggleLock={onToggleLock} />
        )}
        {canvasHeader && (
          <MemoUnifiedRightSidebar part="panel" locked={lock} onToggleLock={onToggleLock} />
        )}
      </div>
    </div>
  );
}

/** Problem title, catalog pager, step counter, language toolbar, and the inspector rail. */
function ProblemCanvasHeader({
  lock,
  onToggleLock,
  onTidy,
}: {
  lock: boolean;
  onToggleLock: () => void;
  onTidy: () => void;
}) {
  const { item } = useCanvasStatic();
  return (
    <header className="problem-canvas-header flex min-h-10 min-w-0 shrink-0 items-center gap-2 border-b border-edge bg-panel px-2 max-sm:flex-wrap max-sm:gap-y-0.5 max-sm:pt-1 pointer-coarse:min-h-12">
      <h1 className="min-w-0 truncate text-sm font-semibold text-ink max-sm:flex-1">
        {item.title}
      </h1>
      <div className="nodrag flex min-w-0 items-center gap-1">
        <ProblemPagerSlot
          className="studio-command__pager--compact problem-canvas-header__pager"
          problemTitle={item.title}
        />
        <HeaderStepSlot />
      </div>
      <CanvasVariantSwitcher surface="bar" />
      <div className="ms-auto flex min-w-0 items-center gap-1 max-sm:basis-full max-sm:justify-between">
        <CanvasToolbar lock={lock} onToggleLock={onToggleLock} onTidy={onTidy} placement="header" />
        <UnifiedRightSidebar part="rail" />
      </div>
    </header>
  );
}

/** Iterative / Recursive and the like; part of the header, so it never sits over its tools. */
function CanvasVariantSwitcher({ surface }: { surface: 'bar' | 'floating' }) {
  const { item } = useCanvasStatic();
  const variant = useAnimationVariant();
  if (!variant || !item.pluginId) return null;
  return (
    <Suspense fallback={null}>
      <VariantSwitcher
        problemId={problemContentIdForItem(item) ?? item.pluginId}
        itemId={item.id}
        activeId={variant.activeAnimationId ?? item.pluginId}
        onSelect={variant.onSelectAnimation}
        surface={surface}
      />
    </Suspense>
  );
}
