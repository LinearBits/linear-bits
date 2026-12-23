import { useEffect, useRef, useState } from 'react';
import { BrainIcon, DicesIcon, SparklesIcon, TargetIcon, ZapIcon } from 'lucide-react';
import { countLabel } from '@/lib/utils/plural';
import './dashboard-analytics.css';

export interface PracticeShufflerPoolItem {
  id: string;
  title: string;
  diff: string;
}

export interface PracticeShufflerProps {
  pool?: readonly PracticeShufflerPoolItem[] | undefined;
  weakestProblemId?: string | undefined;
  weakestTopic?: string | undefined;
  dueReviewsCount?: number | undefined;
  onOpenProblem?: ((problemId: string) => void) | undefined;
  onOpenReviews?: (() => void) | undefined;
}

const EMPTY_POOL: readonly PracticeShufflerPoolItem[] = [];

export function PracticeShufflerWidget({
  pool = EMPTY_POOL,
  weakestProblemId,
  weakestTopic,
  dueReviewsCount,
  onOpenProblem,
  onOpenReviews,
}: PracticeShufflerProps) {
  const [surpriseItem, setSurpriseItem] = useState<PracticeShufflerPoolItem | null>(null);
  const [isRolling, setIsRolling] = useState(false);
  const rollTimer = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(
    () => () => {
      if (rollTimer.current != null) clearInterval(rollTimer.current);
    },
    [],
  );

  const rollSurprise = () => {
    if (rollTimer.current != null || pool.length === 0) return;
    setIsRolling(true);
    let count = 0;
    rollTimer.current = setInterval(() => {
      const idx = Math.floor(Math.random() * pool.length);
      const picked = pool[idx];
      if (picked) setSurpriseItem(picked);
      count += 1;
      if (count > 6 && rollTimer.current != null) {
        clearInterval(rollTimer.current);
        rollTimer.current = null;
        setIsRolling(false);
      }
    }, 80);
  };

  return (
    <div className="da-card" role="region" aria-label="Quick Practice Shuffler">
      <div className="da-head">
        <span className="da-title">
          <ZapIcon size={16} className="text-warn" aria-hidden="true" />
          Smart Practice Shuffler
        </span>
        <span className="da-badge">Instant Launch</span>
      </div>

      <div className="da-shuffler-actions">
        {/* Card 1: Attack Weakest */}
        <button
          tabIndex={!weakestProblemId ? -1 : 0}
          type="button"
          className="da-shuffler-btn"
          disabled={!weakestProblemId}
          onClick={() => {
            if (weakestProblemId) onOpenProblem?.(weakestProblemId);
          }}
          title={
            weakestTopic
              ? `Attack your weakest area: ${weakestTopic}`
              : 'Solve a few problems to find your weak spot'
          }
        >
          <TargetIcon size={18} className="text-bad" aria-hidden="true" />
          <span className="da-shuffler-title">Attack Weak Spot</span>
          <span className="da-shuffler-sub truncate max-w-full">
            {weakestTopic ?? 'No weak spot yet'}
          </span>
        </button>

        {/* Card 2: 5-min SRS Review Blitz */}
        <button
          tabIndex={!onOpenReviews ? -1 : 0}
          type="button"
          className="da-shuffler-btn"
          disabled={!onOpenReviews}
          onClick={() => onOpenReviews?.()}
          title="Start 5-min Spaced Repetition Blitz"
        >
          <BrainIcon size={18} className="text-accent" aria-hidden="true" />
          <span className="da-shuffler-title">5-Min Blitz</span>
          <span className="da-shuffler-sub">
            {dueReviewsCount === undefined
              ? 'Spaced review'
              : `${countLabel(dueReviewsCount, 'card')} due`}
          </span>
        </button>

        {/* Card 3: Surprise Roulette */}
        <button
          tabIndex={0}
          type="button"
          className="da-shuffler-btn"
          disabled={pool.length === 0}
          onClick={rollSurprise}
          title="Roll a random practice problem"
        >
          <DicesIcon
            size={18}
            className={`text-good ${isRolling ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          <span className="da-shuffler-title">Surprise Me</span>
          <span className="da-shuffler-sub">Roll Roulette</span>
        </button>
      </div>

      <div className="flex items-center justify-between text-xs pt-1 border-t border-edge text-ink3">
        <span className="truncate flex items-center gap-1.5">
          <SparklesIcon size={12} className="text-accent shrink-0" aria-hidden="true" />
          <span className="truncate">
            {surpriseItem ? (
              <>
                Selected: <strong className="text-ink">{surpriseItem.title}</strong> (
                {surpriseItem.diff})
              </>
            ) : (
              'Roll to pick a problem'
            )}
          </span>
        </span>

        {onOpenProblem && surpriseItem ? (
          <button
            tabIndex={0}
            type="button"
            className="text-xs text-accent hover:underline font-semibold shrink-0"
            onClick={() => onOpenProblem(surpriseItem.id)}
          >
            Launch &rarr;
          </button>
        ) : null}
      </div>
    </div>
  );
}
