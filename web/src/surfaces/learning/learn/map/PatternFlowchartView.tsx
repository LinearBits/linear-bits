import { useCallback, useMemo, useState } from 'react';
import { Panel } from '@xyflow/react';
import { SidePanel } from '@linearbits/design/ui/SectionedDialog';
import { PatternCanvasGraph } from './PatternCanvasGraph';
import {
  AlertTriangleIcon,
  ArrowLeftIcon,
  ArrowRightIcon,
  CheckIcon,
  CheckCircle2Icon,
  CircleIcon,
  CopyIcon,
  RotateCcwIcon,
  ZapIcon,
} from 'lucide-react';
import { getBrowseItemsForCategory } from '@/content/browse';
import { useLiveCatalog } from '@/content/catalogStore';
import type { Difficulty, Item } from '@/content/types';
import { navigateToAppUrl } from '@/lib/navigation/appRoute';
import { useKeyedCopyFeedback } from '@/hooks/useCopyFeedback';
import { useToast } from '@/shell/ToastProvider';
import {
  CONSTRAINT_COMPLEXITY_RULES,
  PATTERN_FLOWCHART_NODES,
  type FlowchartPatternResult,
} from '@/domain/learn/patternFlowchart';
import {
  TEMPLATE_LANGS,
  templateForLanguage,
  type TemplateLang,
} from '@/domain/learn/patternTemplatesMultiLang';
import { cn } from '@/lib/utils/cn';
import { useLearningStateResolver } from '@/store/study';
import { ProblemListPickerPopover } from '@/surfaces/learning/learn/marks/ProblemListPickerPopover';
import { ProblemSaveButton } from '@/surfaces/learning/learn/marks/ProblemSaveButton';
import { ConstraintCalculatorWidget } from './ConstraintCalculatorWidget';
import { PatternFlashTest } from './PatternFlashTest';

const ALL_RESULTS: readonly FlowchartPatternResult[] = Object.values(
  PATTERN_FLOWCHART_NODES,
).filter((node): node is FlowchartPatternResult => node.kind === 'result');

const DIFF_TONE: Record<Difficulty, string> = {
  Easy: 'border-good/25 bg-goodbg text-good',
  Medium: 'border-warn/25 bg-warnbg text-warn',
  Hard: 'border-bad/25 bg-badbg text-bad',
};

export interface PatternFlowchartViewProps {
  onOpenProblem: (itemId: string) => void;
  onJumpToRoadmapTopic?: (categoryId: string) => void;
  /** Compact padding when rendered inside the CourseAtlas stage. */
  embedded?: boolean;
}

/**
 * Interactive Pattern Decision Flowchart + Constraint-to-Complexity
 * cheat strip, wired directly to LinearBits' live catalog and completion status.
 */
export function PatternFlowchartView({
  onOpenProblem,
  onJumpToRoadmapTopic,
  embedded = false,
}: PatternFlowchartViewProps) {
  const catalog = useLiveCatalog();
  const learningStateFor = useLearningStateResolver();
  const [trail, setTrail] = useState<string[]>(['root']);
  const [inspecting, setInspecting] = useState(false);
  const [quizOpen, setQuizOpen] = useState(false);
  const [templateLang, setTemplateLang] = useState<TemplateLang>('python');
  const { copiedKey: copiedId, copy: copyWithFeedback } = useKeyedCopyFeedback<string>(1600);
  const { push: pushToast } = useToast();

  const currentId = trail[trail.length - 1] ?? 'root';
  const currentNode = PATTERN_FLOWCHART_NODES[currentId] ?? PATTERN_FLOWCHART_NODES.root!;

  const stepTo = useCallback((nextId: string) => {
    if (!PATTERN_FLOWCHART_NODES[nextId]) return;
    setTrail((prev) => {
      const prior = prev.lastIndexOf(nextId);
      return prior < 0 ? [...prev, nextId] : prev.slice(0, prior + 1);
    });
    setInspecting(true);
  }, []);

  const stepBack = () => {
    setTrail((prev) => (prev.length > 1 ? prev.slice(0, -1) : prev));
  };

  const reset = () => setTrail(['root']);

  const jumpDirect = (resultId: string) => {
    if (!PATTERN_FLOWCHART_NODES[resultId]) return;
    setTrail(['root', resultId]);
    setInspecting(true);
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

  const copyTemplate = async (result: FlowchartPatternResult, code: string) => {
    if (!(await copyWithFeedback(`${result.id}:${templateLang}`, code))) {
      pushToast("Couldn't copy to the clipboard.", 'bad');
    }
  };

  return (
    <>
      <PatternCanvasGraph currentId={currentId} onSelect={stepTo} />
      <Panel
        position="top-left"
        className="course-canvas__map-tools"
        data-testid="pattern-flowchart-view"
      >
        <div className="flex flex-wrap items-center gap-1.5">
          {trail.length > 1 ? (
            <button tabIndex={0} type="button" className="atlas-btn" onClick={stepBack}>
              <ArrowLeftIcon size={13} /> Back
            </button>
          ) : null}
          <button
            tabIndex={0}
            type="button"
            className="atlas-btn"
            onClick={() => setInspecting(true)}
          >
            Decision guide
          </button>
          <button
            tabIndex={0}
            type="button"
            data-testid="flowchart-quiz-me-btn"
            className="atlas-btn"
            onClick={() => {
              setQuizOpen(true);
              setInspecting(true);
            }}
          >
            <ZapIcon size={13} aria-hidden="true" /> Quiz me
          </button>
          <select
            tabIndex={0}
            aria-label="Jump to pattern"
            value={currentNode.kind === 'result' ? currentId : ''}
            onChange={(event) => {
              if (event.target.value) jumpDirect(event.target.value);
            }}
            className="atlas-btn max-w-48"
          >
            <option value="">Jump to pattern…</option>
            {ALL_RESULTS.map((result) => (
              <option key={result.id} value={result.id}>
                {result.pattern}
              </option>
            ))}
          </select>
        </div>
      </Panel>
      <SidePanel
        open={inspecting}
        onClose={() => setInspecting(false)}
        size="large"
        title={currentNode.kind === 'question' ? 'Pattern decision guide' : currentNode.pattern}
        bodyClassName="space-y-4"
      >
        <div className="space-y-3 rounded-lg border border-border-default bg-surface-100 p-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              {!embedded ? (
                <h2 className="m-0 text-base font-semibold tracking-tight text-ink">
                  Pattern Decision Flowchart
                </h2>
              ) : null}
              <p className="m-0 text-xs text-ink2">
                Match input bounds to target complexity, then narrow by data structure and goal.
              </p>
            </div>
            {trail.length > 1 ? (
              <div className="flex items-center gap-1.5">
                <button tabIndex={0} type="button" onClick={stepBack} className="atlas-btn">
                  <ArrowLeftIcon className="h-3.5 w-3.5" aria-hidden="true" />
                  Back
                </button>
                <button tabIndex={0} type="button" onClick={reset} className="atlas-btn">
                  <RotateCcwIcon className="h-3.5 w-3.5" aria-hidden="true" />
                  Start over
                </button>
              </div>
            ) : null}
          </div>

          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 lg:grid-cols-5">
            {CONSTRAINT_COMPLEXITY_RULES.map((rule) => (
              <div
                key={rule.bound}
                className="flex flex-col gap-1 rounded-md border border-border-muted bg-studio px-2.5 py-2 text-xs"
              >
                <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5">
                  <span className="font-mono font-semibold text-ink">{rule.bound}</span>
                  <span className="font-mono text-[12px] text-accent">{rule.targetBigO}</span>
                </div>
                <div className="line-clamp-2 text-[12px] leading-snug text-ink3">
                  {rule.likelyPatterns.join(' · ')}
                </div>
              </div>
            ))}
          </div>
        </div>

        <ConstraintCalculatorWidget />

        <div className="flex items-center justify-end">
          <button
            tabIndex={0}
            type="button"
            aria-pressed={quizOpen}
            onClick={() => setQuizOpen((prev) => !prev)}
            className="inline-flex items-center gap-1.5 rounded-md border border-accent/40 bg-accent-bg px-3 py-1.5 text-xs font-semibold text-accent"
          >
            <ZapIcon className="size-3.5" aria-hidden="true" />
            <span>{quizOpen ? 'Hide Flash-Test' : 'Quiz Me on Pattern Recognition'}</span>
          </button>
        </div>

        {quizOpen ? (
          <PatternFlashTest
            onInspectPattern={(resultId) => {
              setQuizOpen(false);
              jumpDirect(resultId);
            }}
          />
        ) : null}

        {/* Interactive Decision Node or Pattern Diagnosis */}
        {currentNode.kind === 'question' ? (
          <section className="space-y-4 rounded-lg border border-border-default bg-surface-100 p-5">
            <div>
              <span className="font-mono text-[12px] uppercase tracking-wider text-ink3">
                Step {trail.length} of 2
              </span>
              <h3 className="m-0 mt-1 text-base font-semibold text-ink">{currentNode.prompt}</h3>
              <p className="m-0 mt-1 text-xs text-ink2">{currentNode.subprompt}</p>
            </div>

            <div className="grid gap-2.5 sm:grid-cols-2 lg:grid-cols-3">
              {currentNode.choices.map((choice) => (
                <button
                  tabIndex={0}
                  key={choice.nextId}
                  type="button"
                  onClick={() => stepTo(choice.nextId)}
                  className="group flex flex-col justify-start gap-1.5 rounded-lg border border-border-default bg-studio p-3.5 text-left transition hover:border-border-control-hover hover:bg-surface-75"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="text-[13px] font-semibold text-ink group-hover:text-accent">
                      {choice.label}
                    </span>
                    <ArrowRightIcon
                      className="mt-0.5 h-3.5 w-3.5 shrink-0 text-ink3 transition group-hover:translate-x-0.5 group-hover:text-accent"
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
            className="grid gap-4 rounded-lg border border-border-default bg-surface-100 p-5 lg:grid-cols-12"
          >
            <div className="space-y-4 lg:col-span-7">
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded bg-accentbg px-2 py-0.5 font-mono text-[12px] font-semibold uppercase tracking-wider text-accent">
                    Recommended pattern
                  </span>
                  <span className="rounded border border-border-default bg-studio px-2 py-0.5 font-mono text-[12px] text-ink2">
                    {currentNode.complexity}
                  </span>
                </div>
                <h3 className="m-0 mt-2 text-lg font-semibold text-ink">{currentNode.pattern}</h3>
                <p className="m-0 mt-1 text-xs leading-relaxed text-ink2">{currentNode.summary}</p>
              </div>

              <div className="space-y-1.5">
                <div className="font-mono text-[12px] font-semibold uppercase tracking-wider text-ink3">
                  How to spot it
                </div>
                <ul className="m-0 list-none space-y-1 p-0 text-xs text-ink2">
                  {currentNode.signals.map((sig) => (
                    <li key={sig} className="flex items-start gap-2">
                      <CheckIcon
                        className="mt-0.5 h-3.5 w-3.5 shrink-0 text-good"
                        aria-hidden="true"
                      />
                      <span>{sig}</span>
                    </li>
                  ))}
                </ul>
              </div>

              {(() => {
                const resolved = templateForLanguage(
                  currentNode.id,
                  currentNode.template,
                  templateLang,
                );
                return (
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-[12px] font-semibold uppercase tracking-wider text-ink3">
                        Reusable skeleton template
                      </span>
                      <div className="flex flex-wrap items-center gap-1.5">
                        <div
                          role="group"
                          aria-label="Template language"
                          className="inline-flex items-center gap-0.5 rounded-md border border-border-default bg-studio p-0.5"
                        >
                          {TEMPLATE_LANGS.map((langOption) => (
                            <button
                              key={langOption.id}
                              tabIndex={0}
                              type="button"
                              aria-pressed={templateLang === langOption.id}
                              onClick={() => setTemplateLang(langOption.id)}
                              className={cn(
                                'rounded px-2 py-0.5 text-xs font-medium transition-colors',
                                templateLang === langOption.id
                                  ? 'bg-accent-bg font-semibold text-accent'
                                  : 'text-ink3 hover:text-ink',
                              )}
                            >
                              {langOption.label}
                            </button>
                          ))}
                        </div>
                        <button
                          tabIndex={0}
                          type="button"
                          onClick={() => void copyTemplate(currentNode, resolved.code)}
                          className="inline-flex min-h-8 items-center gap-1 rounded border border-border-default bg-studio px-2 py-0.5 text-[12px] text-ink2 transition hover:border-border-stronger hover:text-ink pointer-coarse:min-h-11"
                        >
                          {copiedId === `${currentNode.id}:${templateLang}` ? (
                            <>
                              <CheckIcon className="h-3 w-3 text-good" aria-hidden="true" />
                              Copied
                            </>
                          ) : (
                            <>
                              <CopyIcon className="h-3 w-3" aria-hidden="true" />
                              Copy
                            </>
                          )}
                        </button>
                      </div>
                    </div>
                    <pre className="m-0 overflow-x-auto rounded-md border border-border-muted bg-studio p-3 font-mono text-xs leading-relaxed text-ink">
                      <code>{resolved.code}</code>
                    </pre>
                    {resolved.fallbackToDefault ? (
                      <p className="m-0 text-xs text-ink3">
                        Showing Python reference skeleton for this pattern.
                      </p>
                    ) : null}
                  </div>
                );
              })()}

              <div className="flex items-start gap-2 rounded-md border border-warn/30 bg-warnbg p-3 text-xs text-ink2">
                <AlertTriangleIcon
                  className="mt-0.5 h-4 w-4 shrink-0 text-warn"
                  aria-hidden="true"
                />
                <div>
                  <strong className="text-ink">Classic trap: </strong>
                  {currentNode.pitfall}
                </div>
              </div>
            </div>

            <div className="flex flex-col justify-between space-y-3 rounded-lg border border-border-muted bg-studio p-4 lg:col-span-5">
              <div className="space-y-2.5">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[12px] font-semibold uppercase tracking-wider text-ink3">
                    Drill this pattern ({sampleItems.length})
                  </span>
                  {onJumpToRoadmapTopic ? (
                    <button
                      tabIndex={0}
                      type="button"
                      onClick={() => onJumpToRoadmapTopic(currentNode.categoryId)}
                      className="text-xs font-medium text-accent hover:underline"
                    >
                      View on Skill Map →
                    </button>
                  ) : null}
                </div>

                {sampleItems.length === 0 ? (
                  <div className="space-y-2 rounded-md border border-dashed border-border-default bg-surface-100 p-3 text-xs text-ink3">
                    <p className="m-0">
                      No matching problems loaded in the current catalog subset for this pattern.
                    </p>
                    <button
                      tabIndex={0}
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
                  <ul className="m-0 list-none space-y-1.5 p-0">
                    {sampleItems.map((item) => {
                      const st = learningStateFor(item);
                      const solved = st.completed || st.mastered;
                      return (
                        <li
                          key={item.id}
                          className="flex items-center gap-2 rounded-md border border-border-muted bg-surface-100 px-2.5 py-2"
                        >
                          {solved ? (
                            <CheckCircle2Icon
                              className="h-3.5 w-3.5 shrink-0 text-good"
                              aria-label="Solved"
                            />
                          ) : (
                            <CircleIcon
                              className="h-3.5 w-3.5 shrink-0 text-ink3"
                              aria-hidden="true"
                            />
                          )}
                          <button
                            tabIndex={0}
                            type="button"
                            onClick={() => onOpenProblem(item.id)}
                            className="min-w-0 flex-1 truncate text-left text-xs font-medium text-ink hover:text-accent"
                          >
                            {item.title}
                          </button>
                          {item.difficulty ? (
                            <span
                              className={cn(
                                'shrink-0 rounded border px-1.5 py-0.5 font-mono text-[12px]',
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

              <button tabIndex={0} type="button" onClick={reset} className="atlas-btn w-full">
                Diagnose another problem
              </button>
            </div>
          </section>
        )}

        {/* All Patterns Quick Jump Index */}
        <div className="space-y-2 rounded-lg border border-border-default bg-surface-100 p-4">
          <div className="font-mono text-[12px] font-semibold uppercase tracking-wider text-ink3">
            Jump to pattern ({ALL_RESULTS.length})
          </div>
          <div className="flex flex-wrap gap-1.5">
            {ALL_RESULTS.map((res) => (
              <button
                tabIndex={0}
                key={res.id}
                type="button"
                onClick={() => jumpDirect(res.id)}
                className={cn(
                  'rounded-md border px-2.5 py-1 text-xs font-medium transition',
                  currentId === res.id
                    ? 'border-border-stronger bg-surface-200 text-ink'
                    : 'border-border-muted bg-studio text-ink2 hover:border-border-stronger hover:text-ink',
                )}
              >
                {res.pattern}
              </button>
            ))}
          </div>
        </div>
      </SidePanel>
    </>
  );
}
