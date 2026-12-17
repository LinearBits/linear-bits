import { useCallback, useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { cn } from '@/lib/utils/cn';
import { pageTitle } from '@/lib/seo';
import { DojoLevelsSidebar, type DojoFrameIdentity } from './DojoLevelsSidebar';
import type { DojoNavLevel } from './dojoNav';
import { DojoRouteHeader } from './DojoRouteHeader';
import { useDojoCompactLevels, useDojoMobileViewport } from '../useDojoMobileViewport';
import {
  dojoFrameToneStyle,
  useDojoDocumentTitle,
  useDojoFrameIdentity,
} from './dojoFrameIdentity';

export interface DojoFrameProps {
  /** Registry id of the active dojo. */
  gameId: string;
  levels: DojoNavLevel[];
  activeLevelId: string;
  onSelectLevel: (id: string) => void;
  completedCount: number;
  levelCount: number;
  totalStars: number;
  maxStars: number;
  /** Problem-specific display identity when many Dojos share one renderer. */
  identity?: DojoFrameIdentity | undefined;
  /** Optional extra content below the level list (e.g. Vim's lesson + reference). */
  sidebarExtra?: ReactNode;
  /** Optional override for the levels sidebar initial open state (collapsed by default). */
  defaultLevelsOpen?: boolean;
  /** Restart the active level from the sidebar footer. */
  onRestart: () => void;
  /** The game stage: board, status, touch controls, and overlays. */
  children: ReactNode;
}

export function DojoFrame({
  gameId,
  levels,
  activeLevelId,
  onSelectLevel,
  completedCount,
  levelCount,
  totalStars,
  maxStars,
  identity,
  sidebarExtra,
  defaultLevelsOpen,
  onRestart,
  children,
}: DojoFrameProps) {
  const { dialogOpen, resolved, title, c1, c2 } = useDojoFrameIdentity(gameId, identity);
  const mainRef = useRef<HTMLDivElement>(null);
  const mobileLevels = useDojoMobileViewport();
  const compactLevels = useDojoCompactLevels();
  const [levelsOpen, setLevelsOpen] = useState(() => defaultLevelsOpen ?? false);
  const compactLevelsRef = useRef(mobileLevels || compactLevels);
  const levelsId = useId();
  const panelId = useId();
  const activeLevel = levels.find((level) => level.id === activeLevelId);
  const documentTitle = pageTitle(`${activeLevel?.title ?? 'Practice'} · ${title}`);
  const mobileDrawerOpen = mobileLevels && levelsOpen;
  const activeLevelIndex = levels.findIndex((level) => level.id === activeLevelId);
  const activeTabId =
    activeLevelIndex >= 0 ? `${levelsId}-tab-${levels[activeLevelIndex]?.index ?? 0}` : undefined;
  const handleSelectLevel = useCallback(
    (id: string) => {
      onSelectLevel(id);
      if (mobileLevels) setLevelsOpen(false);
    },
    [mobileLevels, onSelectLevel],
  );
  const toggleLevels = useCallback(() => setLevelsOpen((v) => !v), []);

  useEffect(() => {
    const compact = mobileLevels || compactLevels;
    if (defaultLevelsOpen == null && compact && !compactLevelsRef.current) {
      setLevelsOpen(false);
    }
    compactLevelsRef.current = compact;
  }, [compactLevels, defaultLevelsOpen, mobileLevels]);

  useDojoDocumentTitle(dialogOpen, documentTitle);

  useEffect(() => {
    const main = mainRef.current;
    if (!main) return;
    if (mobileDrawerOpen) main.setAttribute('inert', '');
    else main.removeAttribute('inert');
    return () => main.removeAttribute('inert');
  }, [mobileDrawerOpen]);

  return (
    <div
      className={cn(
        'dojo-frame flex h-full w-full min-h-0 bg-studio',
        levelsOpen ? 'dojo-frame--levels-open' : 'dojo-frame--levels-collapsed',
      )}
      style={dojoFrameToneStyle(c1, c2)}
    >
      {dialogOpen ? null : (
        <h1 className="sr-only">
          {title} — {activeLevel?.title ?? 'Practice'}
        </h1>
      )}
      {dialogOpen ? null : <DojoRouteHeader gameId={gameId} identity={resolved} />}
      {mobileDrawerOpen ? (
        <button
          type="button"
          tabIndex={-1}
          className="dojo-frame__levels-scrim"
          aria-hidden
          onClick={() => setLevelsOpen(false)}
        />
      ) : null}
      <DojoLevelsSidebar
        gameId={gameId}
        levels={levels}
        activeLevelId={activeLevelId}
        onSelectLevel={handleSelectLevel}
        completedCount={completedCount}
        levelCount={levelCount}
        totalStars={totalStars}
        maxStars={maxStars}
        identity={resolved}
        sidebarExtra={sidebarExtra}
        open={levelsOpen}
        onToggle={toggleLevels}
        levelsId={levelsId}
        panelId={panelId}
        mobileDrawer={mobileDrawerOpen}
        onRestart={onRestart}
      />
      <div
        ref={mainRef}
        id={panelId}
        role="tabpanel"
        aria-labelledby={activeTabId}
        className="dojo-frame__main relative flex min-h-0 min-w-0 flex-1 flex-col"
        aria-hidden={mobileDrawerOpen || undefined}
      >
        <div className="dojo-frame__stage-wrap relative flex min-h-0 min-w-0 flex-1 flex-col">
          <div className="dojo-frame__stage relative z-0 flex min-h-0 min-w-0 flex-1 flex-col overflow-hidden">
            {children}
          </div>
        </div>
      </div>
    </div>
  );
}
