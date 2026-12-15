import { ArrowRight, RotateCcw, Trophy } from 'lucide-react';
import { useContext, type ReactNode } from 'react';
import {
  DojoBadge,
  DojoBtn,
  DojoKbd,
  DojoOutcomeOverlay,
  StarRating,
  type DojoStars,
} from './shared';
import { DojoInterviewTakeaway } from './DojoInterviewTakeaway';
import { getDojoTakeaway } from './dojoTakeawayRegistry';
import { DojoTakeawayContext } from './dojoTakeawayContext';

/**
 * The completion overlay every catalog game shares: rating, title, the
 * actions/par/best strip, the game's own closing lines, a sub-par tip, the
 * finale once the ladder is done, and the Next/Replay pair. Games contribute
 * only their copy.
 */
export function DojoCompleteCard({
  stars,
  actions,
  actionsLabel,
  par,
  best,
  nextId,
  titles,
  summary,
  tip,
  finale,
  gameId,
  onNext,
  onReplay,
  children,
}: {
  stars: DojoStars;
  actions: number;
  /** Replaces the default "N actions" badge. */
  actionsLabel?: ReactNode;
  par: number;
  best: number | null | undefined;
  nextId: string | null;
  titles: Record<DojoStars, string>;
  /** One line between the title and the score strip. */
  summary?: ReactNode;
  /** Shown under three stars. */
  tip: ReactNode;
  /** Shown once there is no next level. */
  finale: ReactNode;
  /** When provided, renders the interview pattern takeaway card. */
  gameId?: string;
  onNext: (nextId: string) => void;
  onReplay: () => void;
  children?: ReactNode;
}) {
  const problemTakeaway = useContext(DojoTakeawayContext);
  const takeaway = problemTakeaway ?? (gameId ? getDojoTakeaway(gameId) : null);
  return (
    <DojoOutcomeOverlay ariaLabel="Level complete">
      <StarRating stars={stars} size="lg" animate className="justify-center" />
      <h2 className="mt-2 text-center text-xl font-semibold tracking-tight text-ink">
        {titles[stars]}
      </h2>
      {summary !== undefined ? (
        <p className="mt-1.5 text-center text-sm text-ink2">{summary}</p>
      ) : null}
      <div className="mt-2.5 flex flex-wrap items-center justify-center gap-1.5 tabular-nums">
        <DojoBadge tone="accent">{actionsLabel ?? <>{actions} actions</>}</DojoBadge>
        <DojoBadge tone="muted">par {par}</DojoBadge>
        {best != null ? <DojoBadge tone="good">best {best}</DojoBadge> : null}
      </div>
      {children}
      {stars < 3 ? <p className="mt-2.5 text-center text-sm text-ink2">{tip}</p> : null}
      {!nextId ? (
        <p className="mt-2.5 flex items-center justify-center gap-1.5 text-center text-sm text-good">
          <Trophy className="h-4 w-4 shrink-0" aria-hidden />
          {finale}
        </p>
      ) : null}
      {takeaway ? <DojoInterviewTakeaway data={takeaway} /> : null}
      <div className="mt-4 flex flex-wrap items-center justify-center gap-2.5">
        {nextId ? (
          <DojoBtn
            variant="accent"
            className="vim-overlay-cta"
            onClick={() => onNext(nextId)}
            autoFocus
          >
            Next level
            <ArrowRight className="h-3.5 w-3.5" />
            <DojoKbd className="vim-overlay-cta__kbd">↵</DojoKbd>
          </DojoBtn>
        ) : null}
        <DojoBtn
          variant={nextId ? 'ghost' : 'accent'}
          className="vim-overlay-cta"
          onClick={() => onReplay()}
        >
          <RotateCcw className="h-3.5 w-3.5" />
          Replay
          <DojoKbd className="vim-overlay-cta__kbd">r</DojoKbd>
        </DojoBtn>
      </div>
    </DojoOutcomeOverlay>
  );
}
