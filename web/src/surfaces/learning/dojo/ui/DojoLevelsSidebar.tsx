import { memo, useRef, type ReactNode } from 'react';
import { Layers, PanelLeftClose, type LucideIcon } from 'lucide-react';
import { Tooltip } from '@linearbits/design/components';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import { getDojoGame } from '@/content/dojo/dojoRegistry';
import { DojoChromeBar } from './DojoChromeBar';
import { DojoLevelList } from './DojoLevelList';
import { containDojoModalKey } from './dojoModalKeyboard';
import type { DojoNavLevel } from './dojoNav';

/** Problem-specific display identity when many Dojos share one renderer. */
export interface DojoFrameIdentity {
  title: string;
  concept?: string | undefined;
  c1: string;
  c2: string;
  icon?: LucideIcon | undefined;
}

/** The level rail: collapsed to a tab, or open with the list and the chrome bar. */
export const DojoLevelsSidebar = memo(function DojoLevelsSidebar({
  gameId,
  levels,
  activeLevelId,
  onSelectLevel,
  completedCount,
  levelCount,
  totalStars,
  maxStars,
  sidebarExtra,
  identity,
  open,
  onToggle,
  levelsId,
  panelId,
  mobileDrawer,
  onRestart,
}: {
  gameId: string;
  levels: DojoNavLevel[];
  activeLevelId: string;
  onSelectLevel: (id: string) => void;
  completedCount: number;
  levelCount: number;
  totalStars: number;
  maxStars: number;
  sidebarExtra?: ReactNode;
  identity?: DojoFrameIdentity | undefined;
  open: boolean;
  onToggle: () => void;
  levelsId: string;
  panelId: string;
  mobileDrawer: boolean;
  onRestart: () => void;
}) {
  const sidebarRef = useRef<HTMLElement>(null);
  const levelsTriggerRef = useRef<HTMLButtonElement>(null);
  useFocusTrap(open && mobileDrawer, sidebarRef, {
    onEscape: onToggle,
    initialFocusSelector: '[data-dojo-levels-close]',
    restoreFocusRef: levelsTriggerRef,
    restoreFocusSelector: '[data-dojo-levels-trigger]',
  });
  const game = getDojoGame(gameId);
  const Icon = identity?.icon ?? game?.icon;
  const title = identity?.title ?? game?.title ?? 'Levels';
  const concept = identity?.concept ?? game?.concept ?? 'Levels';
  const c1 = identity?.c1 ?? game?.c1;
  const c2 = identity?.c2 ?? game?.c2;
  const activeIndex = levels.findIndex((l) => l.id === activeLevelId);

  if (!open) {
    return (
      <aside
        ref={sidebarRef}
        id={levelsId}
        className="dojo-frame__levels dojo-frame__levels--collapsed"
        aria-label="Levels"
      >
        <Tooltip label="Show levels">
          <button
            ref={levelsTriggerRef}
            type="button"
            aria-label="Show levels"
            aria-expanded={false}
            aria-controls={levelsId}
            onClick={onToggle}
            className="dojo-frame__levels-tab"
            data-dojo-levels-trigger
          >
            <Layers className="h-[1.125rem] w-[1.125rem]" />
            {activeIndex >= 0 ? (
              <span className="dojo-frame__levels-tab-badge">{activeIndex + 1}</span>
            ) : null}
          </button>
        </Tooltip>
      </aside>
    );
  }

  return (
    <aside
      ref={sidebarRef}
      id={levelsId}
      className="dojo-frame__levels"
      aria-label="Levels"
      role={mobileDrawer ? 'dialog' : undefined}
      aria-modal={mobileDrawer || undefined}
      onKeyDown={(event) => containDojoModalKey(event)}
    >
      <header className="dojo-frame__levels-head">
        {Icon ? (
          <span
            className="dojo-frame__levels-icon"
            style={{ background: `linear-gradient(135deg, ${c1}, ${c2})` }}
          >
            <Icon className="h-[1.125rem] w-[1.125rem]" />
          </span>
        ) : null}
        <div className="min-w-0 flex-1">
          <p className="truncate text-[length:var(--dojo-fs-title,1.0625rem)] font-semibold leading-tight text-ink">
            {title}
          </p>
          <p className="truncate text-[length:var(--dojo-fs-meta,0.8125rem)] text-ink3">
            {activeIndex >= 0 ? `Level ${activeIndex + 1}/${levelCount}` : concept}
          </p>
        </div>
        <Tooltip label="Collapse levels">
          <button
            type="button"
            aria-label="Collapse levels"
            aria-expanded
            aria-controls={levelsId}
            onClick={onToggle}
            className="dojo-frame__levels-close grid h-8 w-8 shrink-0 place-items-center rounded-lg border border-edge text-ink3 transition hover:bg-panel2 hover:text-ink"
            data-dojo-levels-close
          >
            <PanelLeftClose className="h-4 w-4" />
          </button>
        </Tooltip>
      </header>
      <div className="dojo-frame__levels-body">
        <div className="dojo-frame__levels-scroll">
          <DojoLevelList
            levels={levels}
            activeLevelId={activeLevelId}
            onSelectLevel={onSelectLevel}
            levelsId={levelsId}
            panelId={panelId}
          />
          {sidebarExtra ? (
            <div className="mt-3 border-t border-edge/50 px-1.5 pt-3 text-[length:var(--dojo-fs-meta,0.8125rem)]">
              {sidebarExtra}
            </div>
          ) : (
            <div className="dojo-frame__levels-track">
              <div className="dojo-frame__levels-track-header">
                <span className="dojo-frame__levels-track-label">Course Track</span>
                <span className="dojo-frame__levels-track-badge">
                  {completedCount}/{levelCount} Cleared
                </span>
              </div>
              <p className="dojo-frame__levels-track-sub">
                {completedCount === levelCount
                  ? 'All levels cleared! Replay anytime to polish mastery.'
                  : 'Clear each level with precision to unlock stars.'}
              </p>
            </div>
          )}
        </div>
      </div>
      <div className="dojo-frame__levels-footer">
        <DojoChromeBar
          completedCount={completedCount}
          levelCount={levelCount}
          totalStars={totalStars}
          maxStars={maxStars}
          onRestart={onRestart}
        />
      </div>
    </aside>
  );
});
