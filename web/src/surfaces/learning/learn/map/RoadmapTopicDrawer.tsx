import { useId, useMemo, useRef, useState } from 'react';
import { ArrowRight, CheckCircle2, Circle, CircleDot, Play, X } from 'lucide-react';
import { getProblemCompanyFrequency } from '@/content/companyFrequency';
import type { Difficulty } from '@/content/types';
import type { RoadmapNodeLayout } from '@/domain/learn/skillRoadmap';
import { cn } from '@/lib/utils/cn';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import {
  catalogLockPresentation,
  ContentLockChip,
  useLockHold,
} from '@/surfaces/commerce/billing/cards/ContentLockChip';
import { ProblemListPickerPopover } from '@/surfaces/learning/learn/marks/ProblemListPickerPopover';
import { ProblemSaveButton } from '@/surfaces/learning/learn/marks/ProblemSaveButton';
import { useCatalogItemVerdict } from '@/surfaces/learning/learn/premium/CatalogItemGate';

const DIFF_CHIP_STYLE: Record<Difficulty, string> = {
  Easy: 'border-emerald-500/25 bg-emerald-500/10 text-emerald-600 dark:text-emerald-400',
  Medium: 'border-amber-500/25 bg-amber-500/10 text-amber-600 dark:text-amber-400',
  Hard: 'border-rose-500/25 bg-rose-500/10 text-rose-600 dark:text-rose-400',
};

export function RoadmapTopicDrawer({
  node,
  allNodes,
  solvedIds,
  attemptedIds,
  onClose,
  onSelectNode,
  onOpenProblem,
  onStartTopic,
  onOpenCourse,
}: {
  node: RoadmapNodeLayout;
  allNodes: readonly RoadmapNodeLayout[];
  solvedIds: ReadonlySet<string>;
  attemptedIds: ReadonlySet<string>;
  onClose: () => void;
  onSelectNode: (nodeId: string) => void;
  onOpenProblem: (node: RoadmapNodeLayout, itemId: string) => void;
  onStartTopic: (node: RoadmapNodeLayout) => void;
  onOpenCourse?: (categoryId: string) => void;
}) {
  const verdictFor = useCatalogItemVerdict();
  const lockHold = useLockHold();
  const drawerRef = useRef<HTMLDivElement>(null);
  const titleId = useId();
  const [drawerDiff, setDrawerDiff] = useState<Difficulty | 'all'>('all');
  const [hideSolved, setHideSolved] = useState(false);

  useFocusTrap(true, drawerRef, { onEscape: onClose });

  const drawerItems = useMemo(
    () =>
      node.items.filter((item) => {
        if (drawerDiff !== 'all' && item.difficulty !== drawerDiff) return false;
        if (hideSolved && solvedIds.has(item.id)) return false;
        return true;
      }),
    [drawerDiff, hideSolved, node.items, solvedIds],
  );

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-black/40 backdrop-blur-[1px]"
      onClick={onClose}
    >
      <aside
        ref={drawerRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        data-testid="roadmap-topic-drawer"
        onClick={(e) => e.stopPropagation()}
        className="flex h-full w-full max-w-xl flex-col border-l border-edge bg-studio text-ink shadow-2xl"
      >
        <div className="space-y-3 border-b border-edge bg-panel px-5 py-4">
          <div className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <div className="font-mono text-[10px] font-semibold uppercase tracking-wider text-accent">
                Roadmap Topic
              </div>
              <h3 id={titleId} className="m-0 text-lg font-semibold text-ink">
                {node.label}
              </h3>
              <p className="m-0 mt-0.5 text-xs text-ink3">{node.shortDesc}</p>
            </div>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close topic drawer"
              className="rounded-lg p-1.5 text-ink3 transition hover:bg-panel2 hover:text-ink"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => onStartTopic(node)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-semibold text-accent-contrast transition hover:opacity-90"
            >
              <Play className="h-3.5 w-3.5" aria-hidden="true" />
              Practice {node.label}
            </button>
            {onOpenCourse ? (
              <button
                type="button"
                onClick={() => {
                  onClose();
                  onOpenCourse(node.id);
                }}
                className="inline-flex items-center gap-1 rounded-lg border border-edge bg-panel2 px-2.5 py-1.5 text-xs font-medium text-ink2 transition hover:text-ink"
              >
                Open full syllabus
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            ) : null}
            <span className="ml-auto font-mono text-xs font-semibold tabular-nums text-ink2">
              {node.solved}/{node.total} solved
            </span>
          </div>

          {node.prereqIds.length > 0 || node.dependentIds.length > 0 ? (
            <div className="flex flex-wrap items-center gap-1.5 pt-1 text-[11px]">
              {node.prereqIds.length > 0 ? (
                <>
                  <span className="text-ink3">Prereqs:</span>
                  {node.prereqIds.map((pid) => {
                    const target = allNodes.find((n) => n.id === pid);
                    if (!target) return null;
                    return (
                      <button
                        key={pid}
                        type="button"
                        onClick={() => onSelectNode(pid)}
                        className="rounded-md border border-edge bg-panel2 px-1.5 py-0.5 text-ink2 transition hover:border-accent/50 hover:text-ink"
                      >
                        {target.label}
                      </button>
                    );
                  })}
                </>
              ) : null}
              {node.dependentIds.length > 0 ? (
                <>
                  <span className="ml-1 text-ink3">Unlocks:</span>
                  {node.dependentIds.slice(0, 3).map((did) => {
                    const target = allNodes.find((n) => n.id === did);
                    if (!target) return null;
                    return (
                      <button
                        key={did}
                        type="button"
                        onClick={() => onSelectNode(did)}
                        className="rounded-md border border-accent/25 bg-accent/8 px-1.5 py-0.5 text-accent transition hover:bg-accent/15"
                      >
                        {target.label}
                      </button>
                    );
                  })}
                </>
              ) : null}
            </div>
          ) : null}

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <div className="flex items-center gap-1">
              {(['all', 'Easy', 'Medium', 'Hard'] as const).map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => setDrawerDiff(d)}
                  className={cn(
                    'rounded-md border px-2 py-0.5 text-[11px] font-medium transition',
                    drawerDiff === d
                      ? 'border-accent bg-accent/12 text-ink'
                      : 'border-edge bg-panel2 text-ink3 hover:text-ink',
                  )}
                >
                  {d === 'all' ? 'All' : d}
                </button>
              ))}
            </div>
            <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-ink3">
              <input
                type="checkbox"
                checked={hideSolved}
                onChange={(e) => setHideSolved(e.target.checked)}
                className="rounded border-edge accent-accent"
              />
              Hide solved
            </label>
          </div>
        </div>

        <div className="min-h-0 flex-1 overflow-y-auto p-3">
          {drawerItems.length === 0 ? (
            <div className="rounded-lg border border-dashed border-edge p-6 text-center text-xs text-ink3">
              No problems match these drawer filters.
            </div>
          ) : (
            <ul className="space-y-1.5">
              {drawerItems.map((item) => {
                const isSolved = solvedIds.has(item.id);
                const isAttempted = !isSolved && attemptedIds.has(item.id);
                const verdict = verdictFor(item.id);
                const lock = catalogLockPresentation(item, verdict, lockHold);
                const freq = getProblemCompanyFrequency(item);
                return (
                  <li
                    key={item.id}
                    className="flex items-center gap-2.5 rounded-lg border border-edge bg-panel px-3 py-2 transition hover:border-accent/40"
                  >
                    <span
                      className="shrink-0"
                      aria-label={isSolved ? 'Solved' : isAttempted ? 'Attempted' : 'To do'}
                    >
                      {isSolved ? (
                        <CheckCircle2 className="h-4 w-4 text-emerald-500" aria-hidden="true" />
                      ) : isAttempted ? (
                        <CircleDot className="h-4 w-4 text-amber-500" aria-hidden="true" />
                      ) : (
                        <Circle className="h-4 w-4 text-ink3/50" aria-hidden="true" />
                      )}
                    </span>

                    <button
                      type="button"
                      onClick={() => onOpenProblem(node, item.id)}
                      className="min-w-0 flex-1 text-left"
                    >
                      <div className="flex items-center gap-1.5">
                        {lock.locked ? (
                          <ContentLockChip
                            unlock={lock.unlock}
                            itemKind={item.kind}
                            hold={lockHold}
                            iconOnly
                            className="shrink-0"
                          />
                        ) : null}
                        <span className="truncate text-sm font-medium text-ink hover:text-accent">
                          {item.title}
                        </span>
                      </div>
                      {freq.companyCount > 0 ? (
                        <div className="mt-0.5 text-[11px] text-ink3">
                          Asked at {freq.companyCount}{' '}
                          {freq.companyCount === 1 ? 'company' : 'companies'}
                        </div>
                      ) : null}
                    </button>

                    {item.difficulty ? (
                      <span
                        className={cn(
                          'shrink-0 rounded-md border px-1.5 py-0.5 font-mono text-[10px] font-medium',
                          DIFF_CHIP_STYLE[item.difficulty],
                        )}
                      >
                        {item.difficulty}
                      </span>
                    ) : null}

                    <div className="flex shrink-0 items-center gap-1">
                      <ProblemListPickerPopover itemId={item.id} variant="row" />
                      <ProblemSaveButton itemId={item.id} variant="row" />
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </aside>
    </div>
  );
}
