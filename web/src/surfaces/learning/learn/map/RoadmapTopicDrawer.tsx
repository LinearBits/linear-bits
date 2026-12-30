import { useEffect, useId, useMemo, useRef, useState } from 'react';
import {
  ArrowRightIcon,
  CheckCircle2Icon,
  CircleIcon,
  CircleDotIcon,
  PlayIcon,
  XIcon,
} from 'lucide-react';
import { getProblemCompanyBreadth } from '@/content/companyFrequency';
import type { Difficulty } from '@/content/types';
import type { RoadmapNodeLayout } from '@/domain/learn/skillRoadmap';
import { cn } from '@/lib/utils/cn';
import {
  catalogLockPresentation,
  ContentLockChip,
  useLockHold,
} from '@/surfaces/commerce/billing/cards/ContentLockChip';
import { ProblemListPickerPopover } from '@/surfaces/learning/learn/marks/ProblemListPickerPopover';
import { ProblemSaveButton } from '@/surfaces/learning/learn/marks/ProblemSaveButton';
import { useCatalogItemVerdict } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import './course-atlas.css';

const DIFF_CHIP_STYLE: Record<Difficulty, string> = {
  Easy: 'border-good/25 bg-goodbg text-good',
  Medium: 'border-warn/25 bg-warnbg text-warn',
  Hard: 'border-bad/25 bg-badbg text-bad',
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
  const dialogRef = useRef<HTMLDialogElement>(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const pressedOutside = useRef(false);
  const titleId = useId();
  const [drawerDiff, setDrawerDiff] = useState<Difficulty | 'all'>('all');
  const [hideSolved, setHideSolved] = useState(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (!dialog.open) {
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
    }
    const handleClose = () => {
      // Ignore stale async `close` events queued by React StrictMode cleanup
      // when the dialog has already been synchronously re-opened.
      if (!dialog.open) onCloseRef.current();
    };
    dialog.addEventListener('close', handleClose);
    return () => {
      dialog.removeEventListener('close', handleClose);
      if (dialog.open) dialog.close();
    };
  }, []);

  const outsideDialog = (clientX: number, clientY: number) => {
    const dialog = dialogRef.current;
    if (!dialog) return false;
    const rect = dialog.getBoundingClientRect();
    return (
      clientX < rect.left || clientX > rect.right || clientY < rect.top || clientY > rect.bottom
    );
  };

  const drawerItems = useMemo(
    () =>
      node.items.filter((item) => {
        if (drawerDiff !== 'all' && item.difficulty !== drawerDiff) return false;
        if (hideSolved && solvedIds.has(item.id)) return false;
        return true;
      }),
    [drawerDiff, hideSolved, node.items, solvedIds],
  );

  const pct = node.total > 0 ? Math.round((node.solved / node.total) * 100) : 0;

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: 'any' } as Record<string, string>)}
      aria-labelledby={titleId}
      data-testid="roadmap-topic-drawer"
      className="atlas-drawer"
      onPointerDown={(event) => {
        if ('closedBy' in HTMLDialogElement.prototype) return;
        pressedOutside.current = outsideDialog(event.clientX, event.clientY);
      }}
      onPointerUp={(event) => {
        if ('closedBy' in HTMLDialogElement.prototype) return;
        if (pressedOutside.current && outsideDialog(event.clientX, event.clientY)) {
          dialogRef.current?.close();
        }
        pressedOutside.current = false;
      }}
    >
      <div className="atlas-drawer__head">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <div className="font-mono text-[11px] font-medium uppercase tracking-wider text-ink3">
              Topic inspector
            </div>
            <h1 id={titleId} className="m-0 mt-0.5 text-base font-semibold text-ink">
              {node.label}
            </h1>
            <p className="m-0 mt-1 text-xs leading-relaxed text-ink2">{node.shortDesc}</p>
          </div>
          <button
            tabIndex={0}
            type="button"
            onClick={() => dialogRef.current?.close() ?? onClose()}
            aria-label="Close topic drawer"
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-md text-ink3 transition hover:bg-surface-200 hover:text-ink"
          >
            <XIcon className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            tabIndex={0}
            type="button"
            disabled={!node.items.length}
            onClick={() => {
              onClose();
              onStartTopic(node);
            }}
            className="atlas-btn atlas-btn--primary"
          >
            <PlayIcon className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Practice {node.label}</span>
          </button>
          {onOpenCourse ? (
            <button
              tabIndex={0}
              type="button"
              onClick={() => {
                onClose();
                onOpenCourse(node.id);
              }}
              className="atlas-btn"
            >
              <span>Open full syllabus</span>
              <ArrowRightIcon className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          ) : null}
          <span className="ml-auto font-mono text-xs tabular-nums text-ink3">
            {node.solved}/{node.total} ({pct}%)
          </span>
        </div>

        {node.prereqIds.length > 0 || node.dependentIds.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
            {node.prereqIds.length > 0 ? (
              <>
                <span className="text-ink3">Prereqs:</span>
                {node.prereqIds.map((pid) => {
                  const target = allNodes.find((n) => n.id === pid);
                  if (!target) return null;
                  return (
                    <button
                      tabIndex={0}
                      key={pid}
                      type="button"
                      onClick={() => onSelectNode(pid)}
                      className="rounded border border-border-default bg-studio px-1.5 py-0.5 text-ink2 transition hover:border-border-stronger hover:text-ink"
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
                      tabIndex={0}
                      key={did}
                      type="button"
                      onClick={() => onSelectNode(did)}
                      className="rounded border border-border-default bg-studio px-1.5 py-0.5 text-ink2 transition hover:border-accent hover:text-accent"
                    >
                      {target.label}
                    </button>
                  );
                })}
              </>
            ) : null}
          </div>
        ) : null}

        <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5">
          <div className="flex items-center gap-1" role="group" aria-label="Difficulty filter">
            {(['all', 'Easy', 'Medium', 'Hard'] as const).map((d) => (
              <button
                tabIndex={0}
                key={d}
                type="button"
                aria-pressed={drawerDiff === d}
                onClick={() => setDrawerDiff(d)}
                className={cn(
                  'rounded-md border px-2 py-0.5 text-[11px] font-medium transition',
                  drawerDiff === d
                    ? 'border-border-stronger bg-surface-200 text-ink'
                    : 'border-transparent bg-transparent text-ink3 hover:bg-surface-200 hover:text-ink',
                )}
              >
                {d === 'all' ? 'All' : d}
              </button>
            ))}
          </div>
          <label className="inline-flex cursor-pointer items-center gap-1.5 text-xs text-ink2">
            <input
              type="checkbox"
              checked={hideSolved}
              onChange={(e) => setHideSolved(e.target.checked)}
              className="rounded border-border-default accent-accent"
            />
            Hide solved
          </label>
        </div>
      </div>

      <div className="atlas-drawer__body">
        {drawerItems.length === 0 ? (
          <div className="rounded-md border border-dashed border-border-default p-6 text-center text-xs text-ink3">
            No problems match these drawer filters.
          </div>
        ) : (
          <ul className="m-0 list-none space-y-1.5 p-0">
            {drawerItems.map((item) => {
              const isSolved = solvedIds.has(item.id);
              const isAttempted = !isSolved && attemptedIds.has(item.id);
              const verdict = verdictFor(item.id);
              const lock = catalogLockPresentation(item, verdict, lockHold);
              const freq = getProblemCompanyBreadth(item);
              return (
                <li
                  key={item.id}
                  className="flex items-center gap-2.5 rounded-md border border-border-muted bg-surface-100 px-3 py-2 transition hover:border-border-stronger"
                >
                  <span
                    className="shrink-0"
                    aria-label={isSolved ? 'Solved' : isAttempted ? 'Attempted' : 'To do'}
                  >
                    {isSolved ? (
                      <CheckCircle2Icon className="h-3.5 w-3.5 text-good" aria-hidden="true" />
                    ) : isAttempted ? (
                      <CircleDotIcon className="h-3.5 w-3.5 text-warn" aria-hidden="true" />
                    ) : (
                      <CircleIcon className="h-3.5 w-3.5 text-ink3/50" aria-hidden="true" />
                    )}
                  </span>

                  <button
                    tabIndex={0}
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenProblem(node, item.id);
                    }}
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
                      <span
                        className={cn(
                          'truncate text-[13px] font-medium transition hover:text-accent',
                          isSolved ? 'text-ink2' : 'text-ink',
                        )}
                      >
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
                        'shrink-0 rounded border px-1.5 py-0.5 font-mono text-[10px] font-medium',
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
    </dialog>
  );
}
