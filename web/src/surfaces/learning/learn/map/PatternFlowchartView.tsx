import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  Check,
  CheckCircle2,
  Circle,
  Copy,
  GitFork,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { getBrowseItemsForCategory } from '@/content/browse';
import { useLiveCatalog } from '@/content/catalogStore';
import type { Difficulty, Item } from '@/content/types';
import { navigateToAppUrl } from '@/lib/navigation/appRoute';
import {
  CONSTRAINT_COMPLEXITY_RULES,
  PATTERN_FLOWCHART_NODES,
  type FlowchartPatternResult,
} from '@/domain/learn/patternFlowchart';
import { cn } from '@/lib/utils/cn';
import { useLearningStateResolver } from '@/store/study';
import { ProblemListPickerPopover } from '@/surfaces/learning/learn/marks/ProblemListPickerPopover';
import { ProblemSaveButton } from '@/surfaces/learning/learn/marks/ProblemSaveButton';

const ALL_RESULTS: readonly FlowchartPatternResult[] = Object.values(
  PATTERN_FLOWCHART_NODES,
).filter((node): node is FlowchartPatternResult => node.kind === 'result');

const DIFF_TONE: Record<Difficulty, string> = {
  Easy: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
  Medium: 'border-amber-500/25 bg-amber-500/10 text-amber-600 dark:text-amber-400',
  Hard: 'border-rose-500/25 bg-rose-500/10 text-rose-600 dark:text-rose-400',
};

export interface PatternFlowchartViewProps {
  onOpenProblem: (itemId: string) => void;
  onJumpToRoadmapTopic?: (categoryId: string) => void;
}

/**
 * AlgoMonster-style Interactive Pattern Decision Flowchart + Constraint-to-Complexity
 * cheat strip, wired directly to LinearBits' live catalog and completion status.
 */
export function PatternFlowchartView({
  onOpenProblem,
  onJumpToRoadmapTopic,
}: PatternFlowchartViewProps) {
  const catalog = useLiveCatalog();
  const learningStateFor = useLearningStateResolver();
  const [trail, setTrail] = useState<string[]>(['root']);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const currentId = trail[trail.length - 1] ?? 'root';
  const currentNode = PATTERN_FLOWCHART_NODES[currentId] ?? PATTERN_FLOWCHART_NODES.root!;

  const stepTo = (nextId: string) => {
    if (!PATTERN_FLOWCHART_NODES[nextId]) return;
    setTrail((prev) => [...prev, nextId]);
  };

  const stepBack = () => {
    setTrail((prev) => (prev.length > 1 ? prev.slice(0, -1) : prev));
  };

  const reset = () => setTrail(['root']);

  const jumpDirect = (resultId: string) => {
    if (!PATTERN_FLOWCHART_NODES[resultId]) return;
    setTrail(['root', resultId]);
  };

  const sampleItems = useMemo(() => {
    if (currentNode.kind !== 'result') return [];
    const seen = new Set<string>();
    const items: Item[] = [];
    for (const id of currentNode.sampleProblemIds) {
      const it = catalog.getItem(id);
      if (it && !seen.has(it.id)) {
        seen.add(it.id);
        items.push(it);
      }
    }
    if (items.length < 4) {
      const topicProblems = getBrowseItemsForCategory(currentNode.categoryId, catalog).filter(
        (it) => it.kind === 'problem',
      );
      for (const it of topicProblems) {
        if (seen.has(it.id)) continue;
        seen.add(it.id);
        items.push(it);
        if (items.length >= 5) break;
      }
    }
    return items;
  }, [catalog, currentNode]);

  const copyTemplate = async (result: FlowchartPatternResult) => {
    try {
      await navigator.clipboard.writeText(result.template);
      setCopiedId(result.id);
      window.setTimeout(() => setCopiedId((cur) => (cur === result.id ? null : cur)), 1600);
    } catch {
      // Clipboard unavailable in restricted context
    }
  };

  return (
    <div
      data-testid="pattern-flowchart-view"
      className="mx-auto w-full max-w-6xl space-y-5 px-4 py-5 sm:px-6"
    >
      {/* Header + Constraint-to-Complexity Strip */}
      <div className="space-y-3 rounded-xl border border-edge bg-panel p-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <div className="flex items-center gap-1.5 font-mono text-[11px] font-semibold uppercase tracking-wider text-accent">
              <GitFork className="h-3.5 w-3.5" aria-hidden="true" />
              Pattern Decision Flowchart
            </div>
            <h2 className="m-0 mt-0.5 text-base font-semibold text-ink sm:text-lg">
              Identify the right algorithmic pattern from input shape &amp; constraints
            </h2>
          </div>
          {trail.length > 1 ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={stepBack}
                className="inline-flex items-center gap-1 rounded-lg border border-edge bg-panel2 px-2.5 py-1.5 text-xs font-medium text-ink2 transition hover:text-ink"
              >
                <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
                Back
              </button>
              <button
                type="button"
                onClick={reset}
                className="inline-flex items-center gap-1 rounded-lg border border-edge bg-panel2 px-2.5 py-1.5 text-xs font-medium text-ink2 transition hover:text-ink"
              >
                <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                Start over
              </button>
            </div>
          ) : null}
        </div>

        {/* Constraint → Big-O Cheat Strip */}
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
          {CONSTRAINT_COMPLEXITY_RULES.map((rule) => (
            <div
              key={rule.bound}
              className="rounded-lg border border-edge bg-studio px-2.5 py-2 text-xs"
            >
              <div className="flex items-baseline justify-between gap-1">
                <span className="font-mono font-semibold text-accent">{rule.bound}</span>
                <span className="font-mono text-[10px] text-ink2">{rule.targetBigO}</span>
              </div>
              <div className="mt-1 truncate text-[11px] text-ink3">
                {rule.likelyPatterns.join(' · ')}
              </div>
            </div>
          ))}
        </div>
      </div>

      {/* Interactive Decision Node or Pattern Diagnosis */}
      {currentNode.kind === 'question' ? (
        <section className="space-y-4 rounded-xl border border-edge bg-panel p-5">
          <div>
            <span className="font-mono text-[11px] uppercase tracking-wider text-ink3">
              Step {trail.length} of 2
            </span>
            <h3 className="m-0 mt-1 text-lg font-semibold text-ink">{currentNode.prompt}</h3>
            <p className="m-0 mt-1 text-xs text-ink3">{currentNode.subprompt}</p>
          </div>

          <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
            {currentNode.choices.map((choice) => (
              <button
                key={choice.nextId}
                type="button"
                onClick={() => stepTo(choice.nextId)}
                className="group flex flex-col justify-between gap-2 rounded-xl border border-edge bg-studio p-3.5 text-left transition hover:border-accent hover:bg-accent/5"
              >
                <div className="flex items-start justify-between gap-2">
                  <span className="text-sm font-semibold text-ink group-hover:text-accent">
                    {choice.label}
                  </span>
                  <ArrowRight
                    className="mt-0.5 h-4 w-4 shrink-0 text-ink3 transition group-hover:translate-x-0.5 group-hover:text-accent"
                    aria-hidden="true"
                  />
                </div>
                <p className="m-0 text-xs text-ink3">{choice.hint}</p>
              </button>
            ))}
          </div>
        </section>
      ) : (
        <section
          data-testid={`flowchart-result-${currentNode.id}`}
          className="grid gap-4 rounded-xl border border-accent/35 bg-panel p-5 lg:grid-cols-12"
        >
          <div className="space-y-4 lg:col-span-7">
            <div>
              <div className="flex flex-wrap items-center gap-2">
                <span className="inline-flex items-center gap-1 rounded-full bg-accent/15 px-2.5 py-0.5 font-mono text-[10px] font-semibold uppercase tracking-wider text-accent">
                  <Sparkles className="h-3 w-3" aria-hidden="true" />
                  Recommended Pattern
                </span>
                <span className="rounded-md border border-edge bg-panel2 px-2 py-0.5 font-mono text-[11px] text-ink2">
                  {currentNode.complexity}
                </span>
              </div>
              <h3 className="m-0 mt-2 text-xl font-semibold text-ink">{currentNode.pattern}</h3>
              <p className="m-0 mt-1 text-sm text-ink2">{currentNode.summary}</p>
            </div>

            <div className="space-y-1.5">
              <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-ink3">
                How to spot it in an interview
              </div>
              <ul className="space-y-1 text-xs text-ink2">
                {currentNode.signals.map((sig) => (
                  <li key={sig} className="flex items-start gap-2">
                    <Check
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-emerald-500"
                      aria-hidden="true"
                    />
                    <span>{sig}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-ink3">
                  Reusable skeleton template
                </span>
                <button
                  type="button"
                  onClick={() => void copyTemplate(currentNode)}
                  className="inline-flex items-center gap-1 rounded-md border border-edge bg-panel2 px-2 py-0.5 text-[11px] text-ink2 transition hover:text-ink"
                >
                  {copiedId === currentNode.id ? (
                    <>
                      <Check className="h-3 w-3 text-emerald-500" aria-hidden="true" />
                      Copied
                    </>
                  ) : (
                    <>
                      <Copy className="h-3 w-3" aria-hidden="true" />
                      Copy
                    </>
                  )}
                </button>
              </div>
              <pre className="m-0 overflow-x-auto rounded-lg border border-edge bg-studio p-3 font-mono text-xs leading-relaxed text-ink">
                <code>{currentNode.template}</code>
              </pre>
            </div>

            <div className="flex items-start gap-2 rounded-lg border border-amber-500/30 bg-amber-500/8 p-3 text-xs text-ink2">
              <AlertTriangle
                className="mt-0.5 h-4 w-4 shrink-0 text-amber-500"
                aria-hidden="true"
              />
              <div>
                <strong className="text-ink">Classic trap: </strong>
                {currentNode.pitfall}
              </div>
            </div>
          </div>

          <div className="flex flex-col justify-between space-y-3 rounded-xl border border-edge bg-studio p-4 lg:col-span-5">
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <span className="font-mono text-[10px] font-semibold uppercase tracking-wider text-ink3">
                  Drill this pattern ({sampleItems.length})
                </span>
                {onJumpToRoadmapTopic ? (
                  <button
                    type="button"
                    onClick={() => onJumpToRoadmapTopic(currentNode.categoryId)}
                    className="text-xs font-medium text-accent hover:underline"
                  >
                    View on Roadmap →
                  </button>
                ) : null}
              </div>

              {sampleItems.length === 0 ? (
                <div className="space-y-2 rounded-lg border border-dashed border-edge bg-panel/60 p-3 text-xs text-ink3">
                  <p className="m-0">
                    No matching problems loaded in the current catalog subset for this pattern.
                  </p>
                  <button
                    type="button"
                    onClick={() =>
                      navigateToAppUrl(
                        `/learn/studio?pattern=${encodeURIComponent(currentNode.pattern)}`,
                      )
                    }
                    className="inline-flex items-center gap-1 font-medium text-accent hover:underline"
                  >
                    Browse {currentNode.pattern} in Library →
                  </button>
                </div>
              ) : (
                <ul className="space-y-1.5">
                  {sampleItems.map((item) => {
                    const st = learningStateFor(item);
                    const solved = st.completed || st.mastered;
                    return (
                      <li
                        key={item.id}
                        className="flex items-center gap-2 rounded-lg border border-edge bg-panel px-2.5 py-2"
                      >
                        {solved ? (
                          <CheckCircle2
                            className="h-4 w-4 shrink-0 text-emerald-500"
                            aria-label="Solved"
                          />
                        ) : (
                          <Circle className="h-4 w-4 shrink-0 text-ink3/50" aria-hidden="true" />
                        )}
                        <button
                          type="button"
                          onClick={() => onOpenProblem(item.id)}
                          className="min-w-0 flex-1 truncate text-left text-xs font-medium text-ink hover:text-accent"
                        >
                          {item.title}
                        </button>
                        {item.difficulty ? (
                          <span
                            className={cn(
                              'shrink-0 rounded border px-1.5 py-0.5 font-mono text-[10px]',
                              DIFF_TONE[item.difficulty],
                            )}
                          >
                            {item.difficulty}
                          </span>
                        ) : null}
                        <ProblemListPickerPopover itemId={item.id} variant="row" />
                        <ProblemSaveButton itemId={item.id} variant="row" />
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>

            <button
              type="button"
              onClick={reset}
              className="w-full rounded-lg border border-edge bg-panel2 py-2 text-xs font-medium text-ink2 transition hover:text-ink"
            >
              Diagnose another problem
            </button>
          </div>
        </section>
      )}

      {/* All Patterns Quick Jump Index */}
      <div className="space-y-2 rounded-xl border border-edge bg-panel p-4">
        <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-ink3">
          Quick jump to any pattern ({ALL_RESULTS.length})
        </div>
        <div className="flex flex-wrap gap-1.5">
          {ALL_RESULTS.map((res) => (
            <button
              key={res.id}
              type="button"
              onClick={() => jumpDirect(res.id)}
              className={cn(
                'rounded-lg border px-2.5 py-1 text-xs font-medium transition',
                currentId === res.id
                  ? 'border-accent bg-accent/12 text-ink'
                  : 'border-edge bg-studio text-ink2 hover:border-accent/40 hover:text-ink',
              )}
            >
              {res.pattern}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
