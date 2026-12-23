import { memo, useEffect, useId, useRef, useState } from 'react';
import {
  Gamepad2Icon,
  PlayIcon,
  RotateCcwIcon,
  StepForwardIcon,
  LightbulbIcon,
} from 'lucide-react';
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
          tabIndex={!game.canPlay && !game.locked ? -1 : 0}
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
          <Gamepad2Icon aria-hidden="true" /> Play game
          {game.locked ? <ProLockBadge /> : null}
        </button>
      ) : null}
      <button
        tabIndex={0}
        type="button"
        className={cn('arcade-btn arcade-btn--secondary', locked && PRO_LOCK_HOST)}
        aria-label={
          locked ? `Open ${item.title} in the studio (locked)` : `Open ${item.title} in the studio`
        }
        onClick={() => onOpenProblem(item.id)}
      >
        Open studio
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
        <div className="arcade-example__io">
          <span className="arcade-example__label">Input</span>
          <code>{puzzle.exampleInput}</code>
        </div>
        <div className="arcade-example__io">
          <span className="arcade-example__label">Output</span>
          <code>{puzzle.exampleOutput}</code>
        </div>
      </div>
      <div className="arcade-puzzle__stage">
        <ol className="arcade-blocks" aria-label={`${puzzle.title} blocks`}>
          {puzzle.blocks.map((block, index) => (
            <li
              key={block.kind}
              data-complete={active !== null && index < active ? 'true' : undefined}
            >
              <button
                tabIndex={0}
                type="button"
                className="arcade-block"
                data-kind={block.kind}
                aria-pressed={active === index}
                aria-describedby={active === index ? bubbleId : undefined}
                onClick={() => pick(index)}
              >
                <span className="arcade-block__node" aria-hidden="true" />
                <span className="arcade-block__verb">{PUZZLE_BLOCK_LABELS[block.kind]}</span>
                <span className="arcade-block__slot">{block.label}</span>
              </button>
            </li>
          ))}
        </ol>
        <div
          className="arcade-puzzle__notes"
          ref={explanation}
          data-active={active !== null ? 'true' : undefined}
        >
          <div className="arcade-puzzle__notes-head">
            <h4>
              <LightbulbIcon aria-hidden="true" size={15} />
              {active === null ? 'Why it works' : `Step ${active + 1} of ${puzzle.blocks.length}`}
            </h4>
            <div className="arcade-puzzle__pips" aria-hidden="true">
              {puzzle.blocks.map((block, i) => (
                <i
                  key={block.kind}
                  data-state={
                    active === null
                      ? 'idle'
                      : i < active
                        ? 'done'
                        : i === active
                          ? 'active'
                          : 'idle'
                  }
                />
              ))}
            </div>
          </div>
          <p role="status" id={bubbleId}>
            {current?.detail ?? puzzle.insight}
          </p>
          <span className="arcade-puzzle__hint">
            {active === null
              ? 'Select any step on the left or press Run to walk through the reasoning.'
              : PUZZLE_BLOCK_LABELS[current!.kind]}
          </span>
        </div>
      </div>
      <footer className="arcade-puzzle__foot">
        <div className="arcade-puzzle__steps">
          <button tabIndex={0} type="button" className="arcade-btn arcade-btn--step" onClick={step}>
            {active === null ? (
              <PlayIcon aria-hidden="true" />
            ) : (
              <StepForwardIcon aria-hidden="true" />
            )}
            {active === null ? 'Run' : 'Step'}
          </button>
          {active !== null && (
            <button
              tabIndex={0}
              type="button"
              className="arcade-btn arcade-btn--icon"
              aria-label="Reset blocks"
              onClick={() => setActive(null)}
            >
              <RotateCcwIcon aria-hidden="true" />
            </button>
          )}
        </div>
        <div className="arcade-puzzle__actions">
          {item && <PuzzleActions item={item} onOpenProblem={onOpenProblem} />}
        </div>
      </footer>
    </article>
  );
});
