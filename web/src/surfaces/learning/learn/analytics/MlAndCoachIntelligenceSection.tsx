import { countLabel } from '@/lib/utils/plural';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useAppRuntime } from '@/lib/runtime/RuntimeContext';
import {
  ArrowRightIcon,
  BrainCircuitIcon,
  CpuIcon,
  HistoryIcon,
  NotebookPenIcon,
  PinIcon,
  SparklesIcon,
  TrendingUpIcon,
} from 'lucide-react';
import type { Catalog } from '@/content/catalog';
import { MlBadge } from '@linearbits/design/components/MlBadge';
import { isMlRankedPolicy } from '@/domain/learn/recommendations';
import { addToIdeaBoard } from '@/lib/navigation/ideaBoardInbox';
import {
  pullFsrsParamsDetail,
  pullRecommendations,
  pullSkillMastery,
  type FsrsParamsResponse,
  type LearningRecommendation,
  type SkillMastery,
} from '@/platform/api/learningApi';
import { listLearningAiHistory, type LearnerAiMode } from '@/platform/api/learningAi';
import { accountQuery, useAccountQuery } from '@/platform/api/query/accountQuery';
import type { LearningAIHistoryEntry } from '@linearbits/shared/api/learningContracts';
import { actionLabel, readableAuditTime } from '@/surfaces/learning/learn/ai/aiCoachPresentation';
import { useCoachScratchSave } from '@/surfaces/learning/learn/ai/useCoachScratchSave';
import { subscribeAiCoachHistoryDeletion } from '@/store/study/aiCoachHistoryEvents';
import { useAccountCoachHighlightItems } from '@/store/user-prefs/coachHighlights';
import { TOUR_ANCHORS, tourAnchor } from '@/surfaces/learning/learn/tour';

interface MlAndCoachIntelligenceSectionProps {
  ownerId: string;
  catalog: Catalog | null | undefined;
  onOpenProblem: (id: string, options?: { stage?: string }) => void;
  canUsePersonalization?: boolean;
}

function sourceBadgeLabel(source: SkillMastery['source']): string {
  switch (source) {
    case 'blended':
      return 'ML + Statistical Blend';
    case 'ml_difficulty':
      return 'ML Difficulty Prior';
    case 'statistical':
    default:
      return 'Statistical Evidence';
  }
}

const NO_MASTERY: readonly SkillMastery[] = [];
const NO_RECOMMENDATIONS: readonly LearningRecommendation[] = [];

/**
 * Everything below is one account's private data (ML telemetry, saved Coach
 * answers), so the body is keyed by the account: a sign-out or an in-place
 * account switch starts from nothing instead of painting the last account's.
 */
export function MlAndCoachIntelligenceSection(props: MlAndCoachIntelligenceSectionProps) {
  return <MlAndCoachIntelligenceBody key={props.ownerId} {...props} />;
}

function MlAndCoachIntelligenceBody({
  ownerId,
  catalog,
  onOpenProblem,
  canUsePersonalization = true,
}: MlAndCoachIntelligenceSectionProps) {
  const runtime = useAppRuntime();
  // A lapsed entitlement withholds what was read while it held.
  const mlVisible = Boolean(ownerId) && canUsePersonalization;
  const telemetryQuery = useMemo(
    () =>
      mlVisible
        ? accountQuery<{
            mastery: SkillMastery[] | null;
            fsrs: FsrsParamsResponse | null;
            recommendations: LearningRecommendation[] | null;
          }>(
            ['learning', 'ml-coach-telemetry', ownerId],
            async () => {
              const [masteryRes, fsrsRes, recsRes] = await Promise.allSettled([
                pullSkillMastery(ownerId, runtime),
                pullFsrsParamsDetail(),
                pullRecommendations(),
              ]);
              return {
                mastery:
                  masteryRes.status === 'fulfilled' && masteryRes.value.ok && masteryRes.value.data
                    ? masteryRes.value.data
                    : null,
                fsrs:
                  fsrsRes.status === 'fulfilled' && fsrsRes.value.ok && fsrsRes.value.data
                    ? fsrsRes.value.data
                    : null,
                recommendations:
                  recsRes.status === 'fulfilled' && recsRes.value.ok && recsRes.value.data
                    ? recsRes.value.data
                    : null,
              };
            },
            { staleTime: 0 },
          )
        : null,
    [mlVisible, ownerId, runtime],
  );
  const telemetryResult = useAccountQuery(telemetryQuery);
  const ml = mlVisible ? (telemetryResult.data ?? null) : null;
  const masteryRows = (mlVisible && ml?.mastery) || NO_MASTERY;
  const fsrsDetail = mlVisible ? (ml?.fsrs ?? null) : null;
  const recommendations = (mlVisible && ml?.recommendations) || NO_RECOMMENDATIONS;
  const telemetryStatus = !ownerId
    ? 'Sign in to view your telemetry.'
    : !mlVisible
      ? 'Personalization is unavailable for this account.'
      : ml === null
        ? 'Loading telemetry…'
        : null;
  const telemetryFailed = mlVisible && ml && (!ml.mastery || !ml.fsrs || !ml.recommendations);

  const highlightItems = useAccountCoachHighlightItems(ownerId || null);
  const [expandedItemId, setExpandedItemId] = useState<string | null>(null);
  const [coachHistory, setCoachHistory] = useState<LearningAIHistoryEntry[] | 'failed' | null>(
    null,
  );
  const historyRequest = useRef<{ controller: AbortController; deletedIds: Set<string> } | null>(
    null,
  );
  const [pinnedIds, setPinnedIds] = useState<Record<string, boolean>>({});
  const scratchSave = useCoachScratchSave();

  useEffect(() => {
    const unsubscribe = subscribeAiCoachHistoryDeletion((event) => {
      if (!ownerId || event.accountId !== ownerId) return;
      const { historyId } = event;
      if (!historyId) {
        historyRequest.current?.controller.abort();
        setCoachHistory(null);
        setExpandedItemId(null);
        return;
      }
      historyRequest.current?.deletedIds.add(historyId);
      setCoachHistory((current) =>
        Array.isArray(current) ? current.filter((entry) => entry.id !== historyId) : current,
      );
    });
    return () => {
      unsubscribe();
      historyRequest.current?.controller.abort();
    };
  }, [ownerId]);

  const loadCoachHistory = (itemId: string) => {
    historyRequest.current?.controller.abort();
    const controller = new AbortController();
    const deletedIds = new Set<string>();
    historyRequest.current = { controller, deletedIds };
    setCoachHistory(null);
    void listLearningAiHistory(itemId, { signal: controller.signal })
      .then((entries) => {
        if (!controller.signal.aborted) {
          setCoachHistory(entries.filter((entry) => !deletedIds.has(entry.id)));
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) setCoachHistory('failed');
      })
      .finally(() => {
        if (historyRequest.current?.controller === controller) historyRequest.current = null;
      });
  };

  const handleToggleCoachItem = (itemId: string) => {
    if (expandedItemId === itemId) {
      historyRequest.current?.controller.abort();
      setExpandedItemId(null);
      return;
    }
    setExpandedItemId(itemId);
    loadCoachHistory(itemId);
  };

  const handlePinProblem = (itemId: string, title: string) => {
    addToIdeaBoard({ kind: 'problem', id: itemId, title }, { open: false });
    setPinnedIds((prev) => ({ ...prev, [itemId]: true }));
  };

  return (
    <section
      aria-label="Study analytics and saved AI Coach library"
      data-testid="ml-coach-intelligence-section"
      className="rounded-lg border border-edge bg-panel p-4 sm:p-5 space-y-5"
      {...tourAnchor(TOUR_ANCHORS.analyticsCoach)}
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-edge pb-4">
        <div className="flex items-center gap-2.5">
          <span className="flex h-8 w-8 items-center justify-center rounded-md bg-accent/10 text-accent border border-edge">
            <CpuIcon className="h-4 w-4" aria-hidden="true" />
          </span>
          <div>
            <h2 className="text-base font-bold text-ink">Study analytics and AI Coach library</h2>
            <p className="text-xs text-ink3">
              Review scheduling, skill progress, next-up suggestions, and saved AI Coach guidance.
            </p>
          </div>
        </div>
        {telemetryFailed && (
          <button
            tabIndex={0}
            type="button"
            className="shrink-0 self-start rounded border border-edge px-2 py-1 text-xs text-ink2 hover:text-ink"
            onClick={() => {
              void telemetryResult.refetch();
            }}
          >
            Retry telemetry
          </button>
        )}
      </div>

      {/* 3-Column ML Telemetry Cards */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        {/* Card 1: FSRS Memory Optimizer */}
        <div
          data-testid="fsrs-optimizer-card"
          className="rounded-md border border-edge bg-bg p-4 flex flex-col justify-between gap-3"
        >
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-ink flex items-center gap-1.5">
                <SparklesIcon className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                <span>FSRS review schedule</span>
                {fsrsDetail?.scope === 'personal' ? (
                  <MlBadge title="Weights fitted to your reviews by a LinearBits machine-learning optimizer" />
                ) : null}
              </span>
              {fsrsDetail && (
                <span className="rounded bg-panel2 px-2 py-0.5 font-mono text-xs font-medium text-ink2 border border-edge">
                  {fsrsDetail.scope === 'personal' ? 'Personalized Weights' : 'Default Prior'}
                </span>
              )}
            </div>
            <p className="text-xs text-ink3">
              {fsrsDetail
                ? fsrsDetail.scope === 'personal'
                  ? 'Using the saved weights reported by your account.'
                  : 'Using the default FSRS review weights.'
                : (telemetryStatus ?? 'Review schedule details could not load.')}
            </p>
          </div>

          {fsrsDetail && (
            <div className="border-t border-edge pt-2.5 text-xs font-mono text-ink2 space-y-1">
              <div className="flex items-center justify-between">
                <span className="text-ink3">Source:</span>
                <span>{fsrsDetail.source}</span>
              </div>
              <div className="flex items-center justify-between">
                <span className="text-ink3">Policy:</span>
                <span>{fsrsDetail.policyVersion}</span>
              </div>
              {fsrsDetail.w && fsrsDetail.w.length >= 4 ? (
                <div className="flex items-center justify-between">
                  <span className="text-ink3">Initial Stability w[0..3]:</span>
                  <span>
                    {fsrsDetail.w
                      .slice(0, 4)
                      .map((v) => Number(v).toFixed(2))
                      .join(', ')}
                  </span>
                </div>
              ) : null}
            </div>
          )}
        </div>

        {/* Card 2: ML-Blended Skill Mastery */}
        <div
          data-testid="ml-skill-mastery-card"
          className="rounded-md border border-edge bg-bg p-4 flex flex-col justify-between gap-3"
        >
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-ink flex items-center gap-1.5">
                <TrendingUpIcon className="h-3.5 w-3.5 text-good" aria-hidden="true" />
                <span>Skill mastery</span>
                {masteryRows.some((row) => row.source !== 'statistical') ? <MlBadge /> : null}
              </span>
              {mlVisible && ml?.mastery && (
                <span className="rounded bg-panel2 px-2 py-0.5 font-mono text-xs font-medium text-ink2 border border-edge">
                  {countLabel(masteryRows.length, 'skill')} tracked
                </span>
              )}
            </div>
            <p className="text-xs text-ink3">Shows skill progress from your recorded attempts.</p>
          </div>

          {masteryRows.length === 0 ? (
            <p className="text-xs text-ink3 italic">
              {telemetryStatus ??
                (ml?.mastery
                  ? 'Complete problem runs or checkpoints to see skill progress.'
                  : 'Skill mastery could not load.')}
            </p>
          ) : (
            <ul className="divide-y divide-edge max-h-36 overflow-y-auto pr-1">
              {masteryRows.slice(0, 5).map((row) => (
                <li
                  key={row.skillId}
                  className="flex items-center justify-between gap-2 py-2 text-xs"
                >
                  <div className="min-w-0">
                    <span className="font-semibold text-ink block truncate">{row.skillId}</span>
                    <span className="flex items-center gap-1 text-xs text-ink3">
                      {row.source !== 'statistical' ? <MlBadge /> : null}
                      {sourceBadgeLabel(row.source)} · {row.evidenceCount} evidence
                    </span>
                  </div>
                  <span className="font-mono font-bold text-accent shrink-0">
                    {Math.round(row.masteryPct)}%
                  </span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Card 3: ML-Ranked Next Up Recommendations */}
        <div
          data-testid="ml-recommendations-card"
          className="rounded-md border border-edge bg-bg p-4 flex flex-col justify-between gap-3"
        >
          <div className="space-y-1.5">
            <div className="flex items-center justify-between gap-2">
              <span className="text-xs font-semibold text-ink flex items-center gap-1.5">
                <BrainCircuitIcon className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
                <span>Next-up suggestions</span>
                {isMlRankedPolicy(recommendations[0]?.policyVersion) ? <MlBadge /> : null}
              </span>
              {recommendations[0] && (
                <span className="rounded bg-panel2 px-2 py-0.5 font-mono text-xs font-medium text-ink2 border border-edge">
                  {recommendations[0].policyVersion}
                </span>
              )}
            </div>
            <p className="text-xs text-ink3">
              Ranked by overdue SRS urgency and weakest skill gaps.
            </p>
          </div>

          {recommendations.length === 0 ? (
            <p className="text-xs text-ink3 italic">
              {telemetryStatus ??
                (ml?.recommendations
                  ? 'All scheduled reviews and skill queues are caught up.'
                  : 'Recommendations could not load.')}
            </p>
          ) : (
            <ul className="divide-y divide-edge max-h-36 overflow-y-auto pr-1">
              {recommendations.slice(0, 4).map((rec) => {
                const resolvedTitle = catalog?.getItem(rec.itemId)?.title ?? rec.title;
                return (
                  <li key={rec.id} className="flex items-center justify-between gap-2 py-2 text-xs">
                    <div className="min-w-0">
                      <span className="font-semibold text-ink block truncate">{resolvedTitle}</span>
                      <span className="text-xs text-ink3">
                        {rec.reason}
                        {rec.reasonCode ? ` · ${rec.reasonCode.replace(/_/g, ' ')}` : ''}
                      </span>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        tabIndex={0}
                        type="button"
                        onClick={() => handlePinProblem(rec.itemId, resolvedTitle)}
                        className="rounded border border-edge bg-panel px-1.5 py-1 text-xs text-ink2 hover:text-ink"
                        title="Pin to Collaboration Board"
                      >
                        {pinnedIds[rec.itemId] ? 'Pinned' : 'Pin'}
                      </button>
                      <button
                        tabIndex={0}
                        type="button"
                        onClick={() => onOpenProblem(rec.itemId)}
                        className="inline-flex items-center gap-1 rounded bg-accent/15 px-2 py-1 text-xs font-semibold text-accent hover:bg-accent/25"
                      >
                        <span>Practice</span>
                        <ArrowRightIcon className="h-3 w-3" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      {/* Cross-Item Saved AI Coach Guidance Library */}
      <div
        data-testid="saved-coach-library"
        className="rounded-md border border-edge bg-bg p-4 space-y-3"
      >
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <HistoryIcon className="h-4 w-4 text-accent" aria-hidden="true" />
            <h3 className="text-sm font-bold text-ink">
              Saved AI Coach Guidance Library ({highlightItems.length}{' '}
              {highlightItems.length === 1 ? 'item' : 'items'})
            </h3>
          </div>
          <span className="text-xs text-ink3">
            Browse saved Socratic hints, explanations, and review briefs across problems & lessons
          </span>
        </div>

        {highlightItems.length === 0 ? (
          <p className="text-xs text-ink3">
            When you ask AI Coach for hints, explanations, or review briefs on any lesson or
            problem, your saved answers appear here for quick review, board pinning, or scratch
            export.
          </p>
        ) : (
          <ul className="divide-y divide-edge">
            {highlightItems.map((summary) => {
              const title = catalog?.getItem(summary.itemId)?.title ?? summary.itemId;
              const isExpanded = expandedItemId === summary.itemId;

              return (
                <li key={summary.itemId} className="py-3 first:pt-1 last:pb-0 space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <span className="text-xs font-semibold text-ink">{title}</span>
                      <span className="ml-2 rounded bg-accent/10 px-1.5 py-0.5 font-mono text-xs text-accent">
                        {summary.answerCount} saved{' '}
                        {summary.answerCount === 1 ? 'answer' : 'answers'}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5">
                      <button
                        tabIndex={0}
                        type="button"
                        onClick={() => handlePinProblem(summary.itemId, title)}
                        className="inline-flex items-center gap-1 rounded-lg border border-edge bg-bg px-2.5 py-1 text-xs text-ink2 hover:text-ink"
                      >
                        <PinIcon className="h-3 w-3 text-accent" />
                        <span>{pinnedIds[summary.itemId] ? 'Pinned' : 'Pin to board'}</span>
                      </button>
                      <button
                        tabIndex={0}
                        type="button"
                        onClick={() => handleToggleCoachItem(summary.itemId)}
                        className="inline-flex items-center gap-1 rounded-lg border border-edge bg-bg px-2.5 py-1 text-xs font-medium text-ink2 hover:text-ink"
                      >
                        <span>{isExpanded ? 'Hide answers' : 'View saved answers'}</span>
                      </button>
                      <button
                        tabIndex={0}
                        type="button"
                        onClick={() => onOpenProblem(summary.itemId)}
                        className="inline-flex items-center gap-1 rounded-lg bg-accent/15 px-2.5 py-1 text-xs font-semibold text-accent hover:bg-accent/25"
                      >
                        <span>Open</span>
                        <ArrowRightIcon className="h-3 w-3" />
                      </button>
                    </div>
                  </div>

                  {isExpanded && (
                    <div className="border-t border-edge/50 pt-2 space-y-2">
                      {coachHistory === null ? (
                        <p className="text-xs text-ink3">Loading saved Coach guidance…</p>
                      ) : coachHistory === 'failed' ? (
                        <p role="alert" className="text-xs text-bad">
                          Saved guidance could not load.{' '}
                          <button
                            tabIndex={0}
                            type="button"
                            onClick={() => loadCoachHistory(summary.itemId)}
                            className="font-semibold underline"
                          >
                            Try again
                          </button>
                        </p>
                      ) : coachHistory.length === 0 ? (
                        <p className="text-xs text-ink3">
                          Open this item in Studio to view or refresh its saved Coach guidance.
                        </p>
                      ) : (
                        <ul className="space-y-2">
                          {coachHistory.map((entry) => {
                            const modeLabel =
                              entry.mode === 'socratic_hint' && entry.hintLevel
                                ? `Hint ${entry.hintLevel}`
                                : actionLabel(entry.mode as LearnerAiMode);
                            return (
                              <li
                                key={entry.id}
                                className="rounded-md border border-edge bg-panel p-2.5 text-xs space-y-1.5"
                              >
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-semibold text-ink">
                                    {modeLabel} · {readableAuditTime(entry.createdAt)}
                                  </span>
                                  <button
                                    tabIndex={0}
                                    type="button"
                                    // aria-disabled keeps the focus that pressed it; save()
                                    // is a no-op while the pad exists.
                                    aria-disabled={scratchSave.isSaved(entry.id) || undefined}
                                    onClick={() =>
                                      scratchSave.save(entry, { id: summary.itemId, title })
                                    }
                                    className="inline-flex items-center gap-1 rounded border border-edge bg-bg px-2 py-0.5 text-xs text-ink2 hover:text-ink aria-disabled:cursor-default aria-disabled:opacity-70 aria-disabled:hover:text-ink2"
                                  >
                                    <NotebookPenIcon className="h-3 w-3 text-accent" />
                                    <span>
                                      {scratchSave.isSaved(entry.id)
                                        ? 'Saved to scratch'
                                        : 'Save to scratch'}
                                    </span>
                                  </button>
                                </div>
                                <p className="text-ink2 leading-relaxed">{entry.text}</p>
                              </li>
                            );
                          })}
                        </ul>
                      )}
                    </div>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </div>
    </section>
  );
}
