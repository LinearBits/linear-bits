import { createContext, useContext, useLayoutEffect, type ReactNode } from 'react';
import { DojoCompleteCard } from './DojoCompleteCard';
import { DojoPlayBrief } from './DojoPlayBrief';
import { starsForMoves, type DojoStars } from './shared';
import type { DojoGameContextValue } from './dojoGameContext';
import type { DojoStep } from './DojoStage';

/** Every dojo level carries the four fields the brief and outcome card read off it. */
interface DojoCardLevel {
  id: string;
  par: number;
  title: string;
  objective: string;
  lesson: string;
}

type DojoGameCardValue = DojoGameContextValue<DojoCardLevel>;

export const DojoBriefDetailContext = createContext<((detail: string | undefined) => void) | null>(
  null,
);

export interface DojoGameIntroProps {
  game: Pick<DojoGameCardValue, 'level' | 'levelIds' | 'dismissIntro'>;
  /** Key rows, in the wording of the level on screen. */
  keys: DojoStep[];
  /** The one rule or bit of context this level's briefing adds. */
  detail?: string | undefined;
}

/**
 * Publishes the level's optional `detail` rule into the inline `DojoPlayBrief`
 * owned by `DojoGamePage` without mounting a blocking modal overlay. When
 * rendered standalone outside `DojoGamePage`, renders `DojoPlayBrief` directly.
 */
export function DojoGameIntro({ game, detail }: DojoGameIntroProps) {
  const publishDetail = useContext(DojoBriefDetailContext);
  const { level, levelIds } = game;

  useLayoutEffect(() => {
    if (!publishDetail) return;
    publishDetail(detail);
    return () => publishDetail(undefined);
  }, [detail, publishDetail]);

  if (publishDetail) return null;

  return (
    <DojoPlayBrief
      title={level.title}
      objective={level.objective}
      lesson={level.lesson}
      levelNum={Math.max(1, levelIds.indexOf(level.id) + 1)}
      levelCount={levelIds.length}
      detail={detail}
    />
  );
}

export interface DojoGameOutcomeProps {
  game: Pick<
    DojoGameCardValue,
    'gameId' | 'level' | 'actions' | 'progress' | 'nextId' | 'selectLevel' | 'resetLevel'
  >;
  /** The headline for each star count. */
  titles: Record<DojoStars, string>;
  /** Shown under three stars: how the next run saves an action. */
  tip: ReactNode;
  /** Shown once the ladder has no next level. */
  finale: ReactNode;
  /** Replaces the default "N actions" badge where a game counts something else. */
  actionsLabel?: ReactNode;
  /** One line between the title and the score strip. */
  summary?: ReactNode;
  /** The game's own closing lines, under the score strip. */
  children?: ReactNode;
}

/**
 * The completion card every catalog game closes a level with. The rating and
 * the personal best are derived here from the actions spent against the
 * level's par, because deriving them per game is how two games end up scoring
 * the same run differently — `starsForMoves(actions, level.par)` and the
 * `bestMoves` lookup were copied into all 58 cards, and the star a level shows
 * has to be the star the progress store already recorded.
 *
 * Render it only once the level is complete: a game's closing lines read the
 * finished board — the settled dp row, the emitted order, the found path — and
 * those reads are only honest after the win. The caller's early return is what
 * guarantees that, so this component does not re-check `complete` itself.
 */
export function DojoGameOutcome({
  game,
  titles,
  tip,
  finale,
  actionsLabel,
  summary,
  children,
}: DojoGameOutcomeProps) {
  const { gameId, level, actions, progress, nextId, selectLevel, resetLevel } = game;

  return (
    <DojoCompleteCard
      stars={starsForMoves(actions, level.par)}
      actions={actions}
      par={level.par}
      best={progress.levels[level.id]?.bestMoves}
      nextId={nextId}
      titles={titles}
      {...(actionsLabel !== undefined ? { actionsLabel } : {})}
      {...(summary !== undefined ? { summary } : {})}
      tip={tip}
      finale={finale}
      gameId={gameId}
      onNext={selectLevel}
      onReplay={resetLevel}
    >
      {children}
    </DojoCompleteCard>
  );
}
