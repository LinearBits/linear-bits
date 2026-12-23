import { useCallback, useId, useMemo, useRef, useState, type ReactNode, type Ref } from 'react';
import { pageTitle } from '@/lib/seo';
import { playDojoClick } from '@/store/dojo/dojoAudio';
import type { DojoStep } from '../DojoControlDock';
import { DojoRouteHeader } from '../DojoRouteHeader';
import { DojoGuidedActionContext, type DojoGuidedAction } from '../DojoStage';
import type { DojoNavLevel } from '../dojoNav';
import {
  dojoFrameToneStyle,
  useDojoDocumentTitle,
  useDojoFrameIdentity,
} from '../dojoFrameIdentity';
import {
  ArenaController,
  ArenaGuide,
  ArenaLevels,
  ArenaMission,
  type DojoArenaLevel,
} from './DojoArenaParts';
import { useArenaBoardFit } from './useArenaBoardFit';
import './dojo-arena.css';

export interface DojoArenaProps {
  gameId: string;
  levels: DojoNavLevel[];
  activeLevelId: string;
  onSelectLevel: (id: string) => void;
  totalStars: number;
  maxStars: number;
  level: DojoArenaLevel;
  /** The level's one rule, published by the game's intro card. */
  detail?: string | undefined;
  actions: number;
  complete: boolean;
  /** The game's own counters beyond moves, which the controller's meter shows. */
  status: ReactNode;
  board: ReactNode;
  message: ReactNode;
  controls: DojoStep[];
  guidedAction?: DojoGuidedAction | null | undefined;
  onKey: (key: string) => void;
  onRestart: () => void;
  /** The key that also restarts, named on the restart button; null when it is a move. */
  restartKey?: string | null;
  /** The game shell's shake root. */
  stageRef?: Ref<HTMLDivElement>;
  /**
   * `surface` (default) sets the board on a card and fits it to the stage.
   * `canvas` gives a full-bleed board (Vim's flow canvas) the whole playfield
   * and leaves its sizing to the board.
   */
  variant?: 'surface' | 'canvas';
  /** Overlays above the arena — the outcome card. */
  children?: ReactNode;
}

/**
 * The arena layout of a dojo game: one mission card (level, goal, rule, level
 * stepper), the board at full size in the middle, and a controller along the
 * bottom with the moves-against-par meter and every key as a clickable cap.
 * Nothing the learner needs to play sits behind a toggle.
 */
export function DojoArena({
  gameId,
  levels,
  activeLevelId,
  onSelectLevel,
  totalStars,
  maxStars,
  level,
  detail,
  actions,
  complete,
  status,
  board,
  message,
  controls,
  guidedAction,
  onKey,
  onRestart,
  restartKey = 'r',
  stageRef,
  variant = 'surface',
  children,
}: DojoArenaProps) {
  const { dialogOpen, resolved, title, c1, c2 } = useDojoFrameIdentity(gameId);
  const [guideOpen, setGuideOpen] = useState(false);
  const guideId = useId();
  const levelIndex = levels.findIndex((entry) => entry.id === activeLevelId);
  const levelNum = Math.max(1, levelIndex + 1);
  const tone = useMemo(() => dojoFrameToneStyle(c1, c2), [c1, c2]);
  const guided = complete ? null : guidedAction;
  const guidedContext = useMemo(
    () => ({ guidedAction: guided, onExecuteGuidedAction: onKey }),
    [guided, onKey],
  );
  const toggleGuide = useCallback(() => setGuideOpen((open) => !open), []);
  const playfieldRef = useRef<HTMLDivElement>(null);
  const boardRef = useRef<HTMLDivElement>(null);
  useArenaBoardFit(playfieldRef, boardRef, activeLevelId);

  useDojoDocumentTitle(dialogOpen, pageTitle(`${level.title} · ${title}`));

  return (
    <div
      className="dojo-arena"
      data-variant={variant}
      style={tone}
      data-complete={complete || undefined}
      data-game-id={gameId}
    >
      {dialogOpen ? null : (
        <h1 className="sr-only">
          {title} — {level.title}
        </h1>
      )}
      {dialogOpen ? null : <DojoRouteHeader gameId={gameId} identity={resolved} />}
      <ArenaMission
        levelNum={levelNum}
        levelCount={levels.length}
        level={level}
        detail={detail}
        guideOpen={guideOpen}
        guideId={guideId}
        onToggleGuide={toggleGuide}
        onRestart={onRestart}
        restartKey={restartKey}
      >
        <ArenaLevels
          levels={levels}
          activeLevelId={activeLevelId}
          onSelectLevel={onSelectLevel}
          totalStars={totalStars}
          maxStars={maxStars}
        />
      </ArenaMission>
      <div ref={stageRef} className="dojo-arena__stage">
        {status ? <div className="dojo-arena__status">{status}</div> : null}
        <div
          ref={playfieldRef}
          data-dojo-scroll-region
          tabIndex={0}
          role="region"
          aria-label="Dojo playfield"
          className="dojo-arena__playfield"
          onKeyDown={(event) => {
            const field = event.currentTarget;
            if (event.target !== field) return;
            // A click anywhere on the board focuses the playfield; while the
            // fitted board has nothing to scroll, Space is the game's move.
            const scrolls =
              field.scrollHeight > field.clientHeight || field.scrollWidth > field.clientWidth;
            if (scrolls && [' ', 'PageDown', 'PageUp', 'Home', 'End'].includes(event.key)) {
              event.stopPropagation();
            }
          }}
        >
          <DojoGuidedActionContext.Provider value={guidedContext}>
            {variant === 'canvas' ? (
              <div className="dojo-arena__canvas">{board}</div>
            ) : (
              <div ref={boardRef} className="dojo-board-surface dojo-arena__board">
                {board}
              </div>
            )}
          </DojoGuidedActionContext.Provider>
        </div>
        <div className="dojo-arena__feedback">
          {guided ? (
            <button
              tabIndex={0}
              type="button"
              className="dojo-arena__next"
              onClick={(event) => {
                playDojoClick();
                onKey(guided.key);
                event.currentTarget.blur();
              }}
            >
              <span className="dojo-arena__next-label">Next</span>
              <span className="dojo-arena__next-action">{guided.action}</span>
              <kbd>{guided.label || guided.key}</kbd>
            </button>
          ) : null}
          <div className="dojo-arena__message">{message}</div>
        </div>
        {guideOpen ? (
          <ArenaGuide
            id={guideId}
            level={level}
            detail={detail}
            steps={controls}
            onClose={() => setGuideOpen(false)}
          />
        ) : null}
      </div>
      <ArenaController
        steps={controls}
        guidedKey={guided?.key}
        actions={actions}
        par={level.par}
        onKey={onKey}
      />
      {children}
    </div>
  );
}
