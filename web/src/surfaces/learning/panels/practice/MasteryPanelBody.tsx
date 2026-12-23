import { useEffect, useRef } from 'react';
import { TrophyIcon } from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { useProblemStat, useSrsData } from '@/store/persistence';
import { cardFor, useLearningStateResolver, useMasteryPort } from '@/store/study';
import { useMemorizationEntitlement } from '@/surfaces/learning/learn/premium/useMemorizationEntitlement';
import { PRACTICE_ADVANCE_MS } from '../shared/practiceConstants';

import {
  useCanvasActions,
  useCanvasStatic,
  Meter,
  Section,
  Stat,
  StatGrid,
  nodeText,
} from '@/surfaces/collaboration/canvas';
import { BadgesPanelBody } from './BadgesPanelBody';
import { completionPercent } from '@/lib/utils/completionPercent';

/**
 * Merged "Progress" panel (kind `mastery`, absorbs badges). The per-problem
 * mastery meter sits on top; a collapsible "Topic badges" rollup hangs below.
 */
export function MasteryPanelBody() {
  return (
    <div className="practice-panel practice-panel--progress flex min-h-0 flex-1 flex-col gap-2 overflow-y-auto">
      <MasteryContent />
      <Section title="Topic badges" collapsible defaultOpen={false} bordered>
        <BadgesPanelBody />
      </Section>
    </div>
  );
}

/** #51 Mastery meter + streaks (localStorage-backed, per problem). */
function MasteryContent() {
  const { item } = useCanvasStatic();
  const srs = useSrsData();
  const mastery = useMasteryPort();
  const learningStateFor = useLearningStateResolver();
  const { advancePractice } = useCanvasActions();
  const advancePracticeRef = useRef(advancePractice);
  advancePracticeRef.current = advancePractice;
  const s = useProblemStat(item.id);
  const learningState = learningStateFor(item);
  const advancedRef = useRef(false);
  const wasMasteredRef = useRef(learningState.mastered);
  const masteryItemRef = useRef(item.id);
  const effectiveAttempts = s.attempts > 0 ? s.attempts : s.runPassed ? 1 : 0;
  const effectiveCorrect = s.attempts > 0 ? s.correct : s.runPassed ? 1 : 0;
  const acc = completionPercent(effectiveCorrect, effectiveAttempts);

  const card = cardFor(item.id, item.pluginId, srs.cards);
  const band = mastery.bandFor(item.id);
  // The due badge is the memorization READ product; band/mastery stay free.
  const { allowed: memorizationAllowed } = useMemorizationEntitlement();
  const dueForReview = memorizationAllowed && card ? card.due <= Date.now() : false;

  useEffect(() => {
    // A panel kept mounted across problems starts over: an already-mastered one is not newly earned.
    if (masteryItemRef.current !== item.id) {
      masteryItemRef.current = item.id;
      advancedRef.current = false;
      wasMasteredRef.current = learningState.mastered;
      return;
    }
    if (!learningState.mastered) {
      wasMasteredRef.current = false;
      return;
    }
    if (wasMasteredRef.current || advancedRef.current) return;
    wasMasteredRef.current = true;
    // Mark advanced only after fire so advancePractice identity churn can reschedule.
    const t = window.setTimeout(() => {
      advancedRef.current = true;
      advancePracticeRef.current('mastery');
    }, PRACTICE_ADVANCE_MS);
    return () => {
      window.clearTimeout(t);
      if (!advancedRef.current) wasMasteredRef.current = false;
    };
  }, [learningState.mastered, item.id]);

  return (
    <div className="practice-panel practice-panel--mastery nodrag flex flex-col gap-2">
      <div className="mastery-status-row flex items-center gap-2">
        <TrophyIcon
          className="h-5 w-5"
          style={{ color: learningState.mastered ? 'var(--good)' : 'var(--text-3)' }}
        />
        <span className={cn('font-medium text-ink', nodeText.sm)}>
          {learningState.mastered
            ? 'Mastered'
            : learningState.completed
              ? 'Run passed · review next'
              : 'In progress'}
        </span>
        <span className="flex-1" />
        <span className={cn('font-mono tabular-nums text-good', nodeText.base)}>{acc}%</span>
      </div>
      {(card || effectiveAttempts > 0) && (
        <div className="mastery-band-row flex items-center gap-1.5">
          <span className="rounded bg-panel2 px-1.5 py-0.5 text-xs font-semibold text-ink2">
            {band}
          </span>
          {dueForReview && (
            <span className="rounded bg-warnbg px-1.5 py-0.5 text-xs font-semibold text-warn">
              Due for review
            </span>
          )}
        </div>
      )}
      <Meter value={acc} max={100} tone="good" />
      <StatGrid cols={2}>
        <Stat k="attempts" v={s.attempts} />
        <Stat k="streak" v={s.streak} tone="accent" />
        <Stat k="best" v={s.bestStreak} />
      </StatGrid>
      <p className={cn('text-ink3', nodeText.xs)}>
        Mastery requires a canonical Run pass and a successful scheduled review.
      </p>
    </div>
  );
}
