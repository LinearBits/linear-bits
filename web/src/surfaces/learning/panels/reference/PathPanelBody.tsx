import { useEffect, useMemo, useRef } from 'react';
import { LockIcon, RouteIcon, TrophyIcon } from 'lucide-react';
import { useLiveCatalog } from '@/content/catalogStore';
import { buildProblemUnlockGraph, getUnmetPrerequisites } from '@/content/taxonomy';
import { useWorkspaceNavigation } from '@/store/workspace';
import { useLearningStateResolver, type LearningItemState } from '@/store/study';
import { cn } from '@/lib/utils/cn';

import {
  useCanvasStatic,
  Chip,
  EmptyState,
  Meter,
  nodeIconGlyph,
  nodeText,
  nodeTextWrap,
} from '@/surfaces/collaboration/canvas';
import { countLabel } from '@/lib/utils/plural';

interface PathRow {
  id: string;
  title: string;
  step: number;
  mastered: boolean;
  /** Titles of the incomplete prerequisites; empty once the step is complete. */
  unmet: string[];
}

function rowLabel(row: PathRow, current: boolean): string {
  const state = row.mastered
    ? 'mastered'
    : row.unmet.length
      ? `locked, suggested first: ${row.unmet.join(', ')}`
      : current
        ? 'current step'
        : '';
  return `${row.step}. ${row.title}${state ? ` — ${state}` : ''}`;
}

/** #62 Learning path: ordered sequence with mastery + jump-to. */
export function PathPanelBody() {
  const { item } = useCanvasStatic();
  const { openProblem } = useWorkspaceNavigation();
  const learningStateFor = useLearningStateResolver();
  // Subscribe so the path re-renders when the API catalog replaces the boot one.
  const catalog = useLiveCatalog();
  const { rows, idx, masteredCount } = useMemo(() => {
    const states = new Map<string, LearningItemState | null>();
    const stateFor = (id: string) => {
      let state = states.get(id);
      if (state === undefined) {
        const candidate = catalog.getItem(id);
        state = candidate ? learningStateFor(candidate) : null;
        states.set(id, state);
      }
      return state;
    };
    const unlockGraph = buildProblemUnlockGraph(catalog.items, (id) => catalog.getItem(id)?.id);
    const isComplete = (id: string): boolean => stateFor(id)?.completed ?? false;
    let masteredCount = 0;
    const rows: PathRow[] = [];
    for (const it of catalog.requiredItems) {
      if (!it.pluginId) continue;
      const state = stateFor(it.id);
      const mastered = state?.mastered ?? false;
      if (mastered) masteredCount += 1;
      const unmet = state?.completed
        ? []
        : getUnmetPrerequisites(catalog.getItem(it.id)?.id ?? it.id, unlockGraph, isComplete).map(
            (p) => catalog.getItem(p)?.title ?? p,
          );
      rows.push({ id: it.id, title: it.title, step: rows.length + 1, mastered, unmet });
    }
    return { rows, idx: rows.findIndex((row) => row.id === item.id), masteredCount };
  }, [catalog, learningStateFor, item.id]);
  const currentRef = useRef<HTMLLIElement>(null);
  useEffect(() => {
    currentRef.current?.scrollIntoView?.({ block: 'nearest' });
  }, [idx]);

  if (rows.length === 0) {
    return (
      <EmptyState
        icon={<RouteIcon className="h-5 w-5" />}
        title="No learning path yet"
        hint="The required problems appear here in order once the catalog loads."
      />
    );
  }

  return (
    <section className="reference-panel reference-panel--path nodrag learning-path-panel flex min-h-0 flex-1 flex-col gap-2 overflow-hidden">
      <div className="flex shrink-0 items-center justify-between gap-2 px-0.5">
        {/* `idx` is -1 for a problem that is not on the required path — for
            example an optional or reference item. `Math.max(1, …)` turned that
            into a confident "Step 1 of N" for an item with no step at all. */}
        <span className={cn('text-ink3', nodeText.xs)}>
          {idx >= 0
            ? `Step ${idx + 1} of ${rows.length}`
            : `Not on the core path · ${countLabel(rows.length, 'step')}`}
        </span>
        <Chip tone="good" mono>
          {masteredCount} mastered
        </Chip>
      </div>
      <Meter
        value={masteredCount}
        max={rows.length}
        tone="good"
        height={4}
        label="Steps mastered"
      />
      <ol
        className="learning-path-list nowheel min-h-0 flex-1 overflow-y-auto"
        aria-label="Learning path"
      >
        {rows.map((row, i) => {
          const current = i === idx;
          const locked = row.unmet.length > 0;
          return (
            <li key={row.id} ref={current ? currentRef : undefined}>
              <button
                tabIndex={0}
                type="button"
                className={cn(
                  'learning-path-row',
                  current && 'is-current',
                  row.mastered && 'is-mastered',
                  locked && 'is-locked',
                )}
                onClick={() => openProblem(row.id)}
                aria-current={current ? 'step' : undefined}
                aria-label={rowLabel(row, current)}
              >
                <span className="learning-path-row__index" aria-hidden>
                  {row.step}
                </span>
                <span className={cn('learning-path-row__title min-w-0 flex-1', nodeTextWrap)}>
                  {row.title}
                </span>
                {locked && (
                  <LockIcon className={cn(nodeIconGlyph, 'shrink-0 text-ink3')} aria-hidden />
                )}
                {row.mastered && (
                  <TrophyIcon className={cn(nodeIconGlyph, 'shrink-0 text-good')} aria-hidden />
                )}
              </button>
            </li>
          );
        })}
      </ol>
    </section>
  );
}
