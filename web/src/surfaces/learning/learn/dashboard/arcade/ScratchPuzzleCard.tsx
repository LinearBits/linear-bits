import { memo, useEffect, useId, useRef, useState } from 'react';
import { ArrowRight, Gamepad2, Play, RotateCcw, StepForward, Lightbulb } from 'lucide-react';
import type { Item } from '@/content/types';
import { cn } from '@/lib/utils/cn';
import { useProblemGameDojoLaunch } from '@/surfaces/learning/learn/problems/ProblemRecallDojoContext';
import { useCatalogItemAccess } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import { PRO_LOCK_HOST, ProLockBadge } from '@linearbits/design/components/ProLockBadge';
import { PUZZLE_BLOCK_LABELS, type ScratchPuzzle } from './arcadeContent';

/** Play/Open actions; mounted only once the live catalog item exists. */
function PuzzleActions({
  item,
  onOpenProblem,
}: {
  item: Item;
  onOpenProblem: (id: string) => void;
}) {
  const game = useProblemGameDojoLaunch(item);
  const locked = useCatalogItemAccess(item.id).state === 'locked';
  return (
    <>
      {game.hasGame ? (
        <button
          type="button"
          className={cn('arcade-btn arcade-btn--ghost', game.locked && PRO_LOCK_HOST)}
          disabled={!game.canPlay && !game.locked}
          aria-label={
            game.locked
              ? `Play the ${item.title} game — ${game.lockedHint}`
              : `Play the ${item.title} game`
          }
          onClick={() => game.openGame()}
        >
          <Gamepad2 aria-hidden="true" /> Play game
          {game.locked ? <ProLockBadge /> : null}
        </button>
      ) : null}
      <button
        type="button"
        className={cn('arcade-btn arcade-btn--solid', locked && PRO_LOCK_HOST)}
        aria-label={
          locked ? `Open ${item.title} in the studio (locked)` : `Open ${item.title} in the studio`
        }
        onClick={() => onOpenProblem(item.id)}
      >
        Open studio <ArrowRight aria-hidden="true" />
        {locked ? <ProLockBadge /> : null}
      </button>
    </>
  );
}

export const ScratchPuzzleCard = memo(function ScratchPuzzleCard({
  puzzle,
  item,
  onOpenProblem,
}: {
  puzzle: ScratchPuzzle;
  item: Item | undefined;
  onOpenProblem: (id: string) => void;
}) {
  const [active, setActive] = useState<number | null>(null);
  const titleId = useId();
  const bubbleId = useId();
  const explanation = useRef<HTMLDivElement>(null);
  const current = active === null ? null : puzzle.blocks[active];

  useEffect(() => {
    if (current) explanation.current?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }, [current]);

  const pick = (index: number) => {
    setActive((prev) => (prev === index ? null : index));
  };
  const step = () => {
    setActive((prev) => (prev === null ? 0 : (prev + 1) % puzzle.blocks.length));
  };

  return (
    <article className="arcade-puzzle" aria-labelledby={titleId} tabIndex={-1}>
      <header className="arcade-puzzle__head">
        <h3 id={titleId} className="arcade-puzzle__title">
          {item?.title ?? puzzle.title}
        </h3>
        <span className="arcade-pill">{puzzle.tag}</span>
        <span className="study-difficulty" data-difficulty={puzzle.difficulty}>
          {puzzle.difficulty}
        </span>
      </header>

      <p className="arcade-puzzle__prompt">{puzzle.prompt}</p>
      <div className="arcade-example">
        <span>Input</span>
        <code>{puzzle.exampleInput}</code>
        <ArrowRight aria-hidden="true" size={15} />
        <span>Output</span>
        <code>{puzzle.exampleOutput}</code>
      </div>
      <div className="arcade-puzzle__stage">
        <ol className="arcade-blocks" aria-label={`${puzzle.title} blocks`}>
          {puzzle.blocks.map((block, index) => (
            <li key={block.kind}>
              <button
                type="button"
                className="arcade-block"
                data-kind={block.kind}
                aria-pressed={active === index}
                aria-describedby={active === index ? bubbleId : undefined}
                onClick={() => pick(index)}
              >
                <span className="arcade-block__verb">{PUZZLE_BLOCK_LABELS[block.kind]}</span>
                <span className="arcade-block__slot">{block.label}</span>
              </button>
            </li>
          ))}
        </ol>
        <div className="arcade-puzzle__notes" ref={explanation}>
          <h4>
            <Lightbulb aria-hidden="true" size={16} />{' '}
            {active === null ? 'Why it works' : `Step ${active + 1} of ${puzzle.blocks.length}`}
          </h4>
          <p role="status" id={bubbleId}>
            {current?.detail ?? puzzle.insight}
          </p>
        </div>
      </div>
      <footer className="arcade-puzzle__foot">
        <div className="arcade-puzzle__steps">
          <button type="button" className="arcade-btn arcade-btn--step" onClick={step}>
            {active === null ? <Play aria-hidden="true" /> : <StepForward aria-hidden="true" />}
            {active === null ? 'Run' : 'Step'}
          </button>
          {active !== null && (
            <button
              type="button"
              className="arcade-btn arcade-btn--icon"
              aria-label="Reset blocks"
              onClick={() => setActive(null)}
            >
              <RotateCcw aria-hidden="true" />
            </button>
          )}
        </div>
        {item && <PuzzleActions item={item} onOpenProblem={onOpenProblem} />}
      </footer>
    </article>
  );
});
