import { useEffect, useState } from 'react';
import {
  CheckCircle2Icon,
  ChevronRightIcon,
  ListRestartIcon,
  RefreshCwIcon,
  SparklesIcon,
} from 'lucide-react';
import {
  patternQuestSummaryFromApi,
  type PatternQuestSummary,
} from '@/content/patternQuests/fromApi';
import { pullContentPatternQuests } from '@/platform/api/contentApi';
import { countLabel } from '@/lib/utils/plural';
import { assessmentFor, useAssessments } from '@/store/persistence/assessments';
import { cn } from '@/lib/utils/cn';

// Titles come from the authored quest, not from title-casing its id: the id
// derivation rendered 'streams-io' as "Streams Io" and 'stacks-queues' as
// "Stacks Queues", contradicting the session header on the very next screen.

export function PatternQuestPicker({
  onPick,
  onBack,
}: {
  onPick: (quest: PatternQuestSummary) => void;
  onBack: () => void;
}) {
  const assessments = useAssessments();
  const [quests, setQuests] = useState<PatternQuestSummary[] | null>(null);
  const [loadError, setLoadError] = useState(false);
  const [loadAttempt, setLoadAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    setQuests(null);
    setLoadError(false);
    void pullContentPatternQuests()
      .then((rows) => {
        if (cancelled) return;
        if (!rows) {
          setLoadError(true);
          setQuests([]);
          return;
        }
        setQuests(rows.map(patternQuestSummaryFromApi));
      })
      .catch(() => {
        if (!cancelled) {
          setLoadError(true);
          setQuests([]);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [loadAttempt]);

  return (
    <div className="ws-scroll min-h-0 flex-1 overflow-y-auto px-3 pb-10 pt-3">
      <div className="mb-3 flex items-start justify-between gap-3">
        <div>
          <p className="mb-1 text-[length:var(--fs-2xs)] font-semibold uppercase tracking-[0.14em] text-accent">
            Pattern Quest
          </p>
          <h1 className="text-[length:var(--fs-2xl)] font-semibold leading-tight text-ink">
            Name the pattern
          </h1>
          <p className="mt-1 text-[length:var(--fs-sm)] text-ink2">
            Choose a pattern deck and repeat its fixed sequence until every answer is correct.
          </p>
        </div>
        <button
          tabIndex={0}
          type="button"
          onClick={onBack}
          className="shrink-0 rounded-full border border-edge px-3 py-1.5 text-[length:var(--fs-xs)] font-medium text-ink2"
        >
          Back
        </button>
      </div>

      <div className="mb-3 grid grid-cols-2 gap-2" aria-label="Quest rules">
        <div className="rounded-2xl border border-accent/25 bg-accentbg/35 p-3">
          <ListRestartIcon className="h-4 w-4 text-accent" />
          <p className="mt-2 text-[length:var(--fs-xs)] font-semibold text-ink">Fixed sequence</p>
          {/* Questions keep their authored order; the ANSWERS are reshuffled per
              session by `drawQuestQuestions`, so promising both was wrong. */}
          <p className="mt-0.5 text-[length:var(--fs-2xs)] leading-snug text-ink3">
            Questions always come in the same order.
          </p>
        </div>
        <div className="rounded-2xl border border-good/25 bg-good/5 p-3">
          <CheckCircle2Icon className="h-4 w-4 text-good" />
          <p className="mt-2 text-[length:var(--fs-xs)] font-semibold text-ink">Perfect recall</p>
          <p className="mt-0.5 text-[length:var(--fs-2xs)] leading-snug text-ink3">
            One mistake opens review, then restarts at question 1.
          </p>
        </div>
      </div>

      <p className="mb-2 text-[length:var(--fs-2xs)] font-semibold uppercase tracking-[0.12em] text-ink3">
        Choose a pattern deck
      </p>
      {quests === null ? (
        <p
          className="rounded-2xl border border-edge bg-panel/80 p-4 text-sm text-ink3"
          role="status"
        >
          Loading available pattern quests…
        </p>
      ) : loadError ? (
        <div
          className="rounded-2xl border border-edge bg-panel/80 p-4 text-sm text-ink3"
          role="alert"
        >
          <p>Pattern quests could not be loaded.</p>
          <button
            tabIndex={0}
            type="button"
            onClick={() => setLoadAttempt((attempt) => attempt + 1)}
            className="mt-3 inline-flex items-center gap-2 rounded-full border border-edge px-3 py-1.5 font-medium text-ink2"
          >
            <RefreshCwIcon className="h-4 w-4" aria-hidden="true" /> Retry
          </button>
        </div>
      ) : null}
      <ul className="grid gap-2">
        {(quests ?? []).map((quest) => {
          const rec = assessmentFor(assessments, quest.id);
          const passed = !!rec?.passedAt;
          return (
            <li
              key={quest.id}
              className="overflow-hidden rounded-2xl border border-edge bg-panel/80"
            >
              <button
                tabIndex={0}
                type="button"
                onClick={() => onPick(quest)}
                className="flex w-full items-center gap-3 px-3 py-3 text-left transition-colors active:bg-panel2"
              >
                <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accentbg text-accent">
                  <SparklesIcon className="h-4 w-4" />
                </span>
                <span className="min-w-0 flex-1">
                  <span className="flex items-center gap-2">
                    <span className="truncate text-[length:var(--fs)] font-medium text-ink">
                      {quest.title}
                    </span>
                    {passed && <CheckCircle2Icon className="h-4 w-4 shrink-0 text-good" />}
                  </span>
                  <span className="mt-0.5 block text-[length:var(--fs-xs)] text-ink3">
                    {countLabel(quest.questionCount, 'question')} · authored order · perfect run
                    {rec ? ` · best ${rec.bestPct}%` : ''}
                  </span>
                </span>
                <ChevronRightIcon className={cn('h-4 w-4 shrink-0 text-ink3')} />
              </button>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
