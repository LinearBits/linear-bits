import { Fragment, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Loader2Icon, SparklesIcon } from 'lucide-react';
import type { Item } from '@/content';
import { PRO_LOCK_SR_SUFFIX, ProLockGlyph } from '@linearbits/design/components/ProLockBadge';
import {
  createLearningAiRequest,
  requestLearningAi,
  solutionReviewFits,
  type LearningAiResult,
} from '@/platform/api/learningAi';
import { useAiCoachAvailable } from '@/surfaces/learning/learn/ai/useAiCoachAvailable';
import { runQuotaResetLabel, useRunQuota } from '@/surfaces/learning/learn/premium/useRunQuota';
import { useOptionalPremiumUpgrade } from '@/store/billing/premiumUpgradeContext';
import { cn, CTRL_BTN, nodeText } from './runStudioStyles';

type ReviewState =
  | { kind: 'idle' }
  | { kind: 'loading' }
  | { kind: 'done'; result: LearningAiResult }
  | { kind: 'error' };

const UPGRADE_TITLE = 'Get an interviewer-style review';
const UPGRADE_LEDE =
  'Pro reads your accepted solution the way an interviewer would: the edge cases it misses, what it costs, and how it compares with the strongest approach. The estimate and checklist above stay free.';

/**
 * Inline `code` and **bold** spans only; the server refuses fenced code in a
 * review, and anything else stays plain text.
 */
function withInlineMarks(line: string): ReactNode[] {
  return line.split(/(`[^`\n]+`|\*\*[^*\n]+\*\*)/g).map((part, index) => {
    if (part.length > 2 && part.startsWith('`') && part.endsWith('`')) {
      return (
        <code key={index} className="rounded bg-panel2 px-1 font-mono text-[0.92em] text-ink2">
          {part.slice(1, -1)}
        </code>
      );
    }
    if (part.length > 4 && part.startsWith('**') && part.endsWith('**')) {
      return (
        <strong key={index} className="font-semibold">
          {part.slice(2, -2)}
        </strong>
      );
    }
    return <Fragment key={index}>{part}</Fragment>;
  });
}

function ReviewText({ text }: { text: string }) {
  const lines = text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  return (
    <div className="flex flex-col gap-1" data-testid="ai-solution-review-text">
      {lines.map((line, index) => {
        const bullet = /^(?:[-*•]|\d+[.)])\s+/.exec(line);
        return (
          <p key={index} className={cn('m-0', bullet ? 'pl-3 -indent-3' : undefined)}>
            {bullet ? '• ' : null}
            {withInlineMarks(bullet ? line.slice(bullet[0].length) : line)}
          </p>
        );
      })}
    </div>
  );
}

/**
 * The Pro half of the post-accept review: an AI coach pass over the exact
 * source the suite graded. Free accounts keep the estimate and the rule-based
 * checklist and see this control locked; the hosted reply spends one of the
 * plan's `ai_requests`, which Free holds at zero (migration 466).
 */
export function AiSolutionReview({
  item,
  code,
  language,
}: {
  item: Item;
  /** The exact source the accepted suite graded. */
  code: string | null | undefined;
  language: string;
}) {
  const available = useAiCoachAvailable();
  const quota = useRunQuota();
  const premiumUpgrade = useOptionalPremiumUpgrade();
  const [state, setState] = useState<ReviewState>({ kind: 'idle' });
  const pending = useRef<AbortController | null>(null);
  const snapshot = code?.trim() ? code : null;

  useEffect(() => {
    pending.current?.abort();
    pending.current = null;
    setState({ kind: 'idle' });
  }, [snapshot, item.id]);
  useEffect(() => () => pending.current?.abort(), []);

  const spent = quota.aiSpent;
  const refill = runQuotaResetLabel(spent?.resetsAt ?? null);
  const locked = !quota.loading && !quota.errored && !quota.aiAllowed && !spent;
  const fits = snapshot !== null && solutionReviewFits(snapshot);

  const start = useCallback(async () => {
    if (!snapshot || pending.current) return;
    // The plan comes first: a Free learner with long code is still offered Pro.
    if (locked) {
      premiumUpgrade?.open({
        source: 'run-solution-review',
        planId: 'pro',
        title: UPGRADE_TITLE,
        lede: UPGRADE_LEDE,
        featureLabel: 'AI solution review',
      });
      return;
    }
    if (!fits || spent) return;
    const controller = new AbortController();
    pending.current = controller;
    setState({ kind: 'loading' });
    try {
      const result = await requestLearningAi(
        {
          ...createLearningAiRequest('solution_review', item.id, true, {
            // "Review again" asks for a fresh read, not the cached one.
            ...(state.kind === 'done' ? { forceRefresh: true } : {}),
          }),
          code: snapshot,
          language,
        },
        {
          title: item.title,
          learningObjectives: item.learningObjectives ?? [],
          skillIds: item.skillIds ?? [],
        },
        { signal: controller.signal },
      );
      if (controller.signal.aborted) return;
      setState({ kind: 'done', result });
      void quota.refresh();
    } catch (error) {
      if (error instanceof DOMException && error.name === 'AbortError') return;
      setState({ kind: 'error' });
    } finally {
      if (pending.current === controller) pending.current = null;
    }
  }, [fits, item, language, locked, premiumUpgrade, quota, snapshot, spent, state.kind]);

  if (!available || !snapshot) return null;

  const quotaSpent = state.kind === 'done' && state.result.fallbackReason === 'quota_exceeded';
  return (
    <section
      className="tal-run__suite-perf mt-1 flex flex-col gap-1.5"
      aria-label="AI solution review"
      data-testid="ai-solution-review"
    >
      <div className="flex flex-wrap items-center gap-2">
        <button
          tabIndex={0}
          type="button"
          className={cn(CTRL_BTN, nodeText['2xs'])}
          onClick={() => void start()}
          disabled={
            state.kind === 'loading' || quota.loading || Boolean(spent) || (!fits && !locked)
          }
          aria-describedby={`ai-review-note-${item.id}`}
        >
          <ProLockGlyph locked={locked}>
            {state.kind === 'loading' ? (
              <Loader2Icon className="h-3 w-3 animate-spin" aria-hidden />
            ) : (
              <SparklesIcon className="h-3 w-3" aria-hidden />
            )}
          </ProLockGlyph>
          {state.kind === 'done' ? 'Review again' : 'Interviewer review'}
          {locked ? <span className="sr-only">{PRO_LOCK_SR_SUFFIX}</span> : null}
        </button>
        <span id={`ai-review-note-${item.id}`} className="text-ink3">
          {locked
            ? 'Pro: edge cases, cost, and how it compares with the best approach.'
            : spent
              ? `No AI replies left right now${refill ? `; they refill ${refill}` : ''}.`
              : fits
                ? 'Sends this solution to the AI coach and uses one AI reply.'
                : 'This solution is longer than a review reads (5,600 bytes of code).'}
        </span>
      </div>
      {state.kind === 'loading' ? (
        <p className="m-0 text-ink3" aria-live="polite">
          Reading your solution like an interviewer…
        </p>
      ) : null}
      {state.kind === 'error' ? (
        <p className="m-0 text-ink3" role="alert">
          The review could not load. Try again in a moment.
        </p>
      ) : null}
      {state.kind === 'done' ? (
        <div
          className={cn('text-ink2', state.result.fallback ? 'text-ink3' : undefined)}
          aria-live="polite"
        >
          {quotaSpent ? (
            <p className="m-0">No AI replies are left on your plan right now.</p>
          ) : (
            <ReviewText text={state.result.text} />
          )}
        </div>
      ) : null}
    </section>
  );
}
