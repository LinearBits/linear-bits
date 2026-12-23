import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { createAnimationFrameScheduler } from '@/lib/performance/animationFrameScheduler';
import {
  ArrowRightIcon,
  CheckCircle2Icon,
  CircleIcon,
  CircleDotIcon,
  ListChecksIcon,
  LockIcon,
  LogOutIcon,
  ShuffleIcon,
  Undo2Icon,
} from 'lucide-react';
import { useCatalog } from '@/content/catalogLive';
import { DifficultyChip, Meter } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { chromeText } from '@/shell/chromeUi';
import { useCatalogItemVerdict } from '@/surfaces/learning/learn/premium/CatalogItemGate';
import {
  clearGalleryPagerSession,
  type GalleryPagerSession,
} from '@/store/study/galleryPagerSession';
import { isUnknownCatalogItem } from '@/store/navigation/shareState';
import { useWorkspaceNavigation } from '@/store/workspace';
import { planItemFallbackTitle } from './planItemLabel';
import { requestPlanOpen } from './planOpenRequest';
import { nextIncompleteIndex } from './planRunAdvance';
import { usePlanScope } from '@/store/study/planRunSignal';
import { setPracticeShuffled, setPracticeTodoOnly } from './practicePagerScope';

const PANEL_WIDTH = 336;
const GAP = 6;

type PanelPlace = { top?: number; bottom?: number; left: number; maxHeight: number };

function placePanel(anchor: HTMLElement): PanelPlace {
  const rect = anchor.getBoundingClientRect();
  const width = Math.min(PANEL_WIDTH, window.innerWidth - 16);
  const left = Math.min(
    Math.max(8, rect.left + rect.width / 2 - width / 2),
    window.innerWidth - width - 8,
  );
  const below = window.innerHeight - rect.bottom - GAP - 12;
  const above = rect.top - GAP - 12;
  if (below >= 260 || below >= above) {
    return { top: rect.bottom + GAP, left, maxHeight: Math.max(180, below) };
  }
  // Pinned by its foot, so a short set still opens right above the pager.
  return { bottom: window.innerHeight - rect.top + GAP, left, maxHeight: Math.max(180, above) };
}

/**
 * Jump list for the Practice set the open problem belongs to.
 *
 * Every problem in the set with its done / locked state, the open one marked,
 * plus the set's own controls: skip what is done, shuffle the walk, jump to
 * the next problem still to do, head back to the plan, or leave the set and
 * page the catalog again.
 */
export function PracticeSetNavigator({
  anchor,
  session,
  activeItemId,
  onOpen,
  onClose,
}: {
  anchor: HTMLElement;
  session: GalleryPagerSession;
  activeItemId: string | undefined;
  onOpen: (itemId: string) => void;
  onClose: (options?: { restoreFocus?: boolean }) => void;
}) {
  const { catalog } = useCatalog();
  const { enterPlans } = useWorkspaceNavigation();
  const lockVerdictFor = useCatalogItemVerdict();
  const plan = usePlanScope();
  const panelRef = useRef<HTMLDivElement>(null);
  const listRef = useRef<HTMLUListElement>(null);
  const [place, setPlace] = useState(() => placePanel(anchor));
  const planLoaded = Boolean(session.planId) && plan.planId === session.planId;
  const completed = planLoaded ? plan.completed : null;
  const title = session.filterDescription || 'Practice set';

  const rows = useMemo(
    () =>
      session.itemIds.map((id) => {
        const item = catalog.getItem(id);
        const verdict = lockVerdictFor(id);
        return {
          id,
          title: item?.title ?? planItemFallbackTitle(id),
          difficulty: item?.difficulty,
          done: completed?.has(id) ?? false,
          locked:
            !item || verdict.locked || verdict.reason !== undefined || isUnknownCatalogItem(id),
        };
      }),
    [catalog, completed, lockVerdictFor, session.itemIds],
  );
  const doneCount = rows.filter((row) => row.done).length;
  const currentIndex = rows.findIndex((row) => row.id === activeItemId);
  const unreachable = useMemo(
    () => new Set(rows.filter((row) => row.locked).map((row) => row.id)),
    [rows],
  );
  const nextTodoIndex = completed
    ? nextIncompleteIndex(session.itemIds, completed, Math.max(currentIndex, -1), unreachable)
    : null;
  const nextTodo =
    nextTodoIndex !== null && nextTodoIndex !== currentIndex ? rows[nextTodoIndex] : undefined;
  const planOrder = useMemo(() => {
    if (!planLoaded) return [...session.itemIds];
    const members = new Set(session.itemIds);
    const order = plan.itemIds.filter((id) => members.has(id));
    return order.length > 0 ? order : [...session.itemIds];
  }, [plan.itemIds, planLoaded, session.itemIds]);

  useLayoutEffect(() => {
    const reposition = () =>
      setPlace((prev) => {
        const next = placePanel(anchor);
        return prev.top === next.top &&
          prev.bottom === next.bottom &&
          prev.left === next.left &&
          prev.maxHeight === next.maxHeight
          ? prev
          : next;
      });
    const frame = createAnimationFrameScheduler(reposition);
    window.addEventListener('resize', frame.schedule, { passive: true });
    window.addEventListener('scroll', frame.schedule, { capture: true, passive: true });
    return () => {
      frame.cancel();
      window.removeEventListener('resize', frame.schedule);
      window.removeEventListener('scroll', frame.schedule, true);
    };
  }, [anchor]);

  // Land on the open problem so ↑/↓ start from where the learner is.
  useEffect(() => {
    const list = listRef.current;
    const current =
      list?.querySelector<HTMLElement>('[aria-current="true"]') ??
      list?.querySelector<HTMLElement>('[role="menuitem"]');
    current?.focus({ preventScroll: true });
    current?.scrollIntoView?.({ block: 'nearest' });
  }, []);

  useEffect(() => {
    const onPointerDown = (event: PointerEvent) => {
      const target = event.target as Node | null;
      if (!target) return;
      if (panelRef.current?.contains(target) || anchor.contains(target)) return;
      onClose({ restoreFocus: false });
    };
    document.addEventListener('pointerdown', onPointerDown, true);
    return () => document.removeEventListener('pointerdown', onPointerDown, true);
  }, [anchor, onClose]);

  const onKeyDown = useCallback(
    (event: React.KeyboardEvent<HTMLDivElement>) => {
      if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        onClose({ restoreFocus: true });
        return;
      }
      const items = [
        ...(listRef.current?.querySelectorAll<HTMLElement>('[role="menuitem"]') ?? []),
      ];
      const at = items.indexOf(document.activeElement as HTMLElement);
      if (at < 0) return;
      let next = -1;
      if (event.key === 'ArrowDown') next = Math.min(items.length - 1, at + 1);
      else if (event.key === 'ArrowUp') next = Math.max(0, at - 1);
      else if (event.key === 'Home') next = 0;
      else if (event.key === 'End') next = items.length - 1;
      if (next < 0) return;
      event.preventDefault();
      items[next]?.focus();
    },
    [onClose],
  );

  const toggleButton = (on: boolean) =>
    cn(
      'inline-flex items-center gap-1 rounded-lg border px-2 py-1 transition-colors disabled:cursor-not-allowed disabled:opacity-40',
      chromeText.xs,
      on
        ? 'border-accent/60 bg-accent/10 font-semibold text-accent'
        : 'border-edge text-ink2 hover:bg-panel2 hover:text-ink',
    );

  return createPortal(
    <div
      ref={panelRef}
      role="dialog"
      aria-modal="false"
      aria-label={`Practice set: ${title}`}
      data-testid="practice-set-navigator"
      // ←/→ here move inside the panel, never the problem behind it.
      data-pager-keys-off=""
      className="practice-set-navigator fixed flex flex-col overflow-hidden rounded-xl border border-edge bg-panel text-ink shadow-theme-lg"
      style={{
        top: place.top,
        bottom: place.bottom,
        left: place.left,
        width: Math.min(PANEL_WIDTH, window.innerWidth - 16),
        maxHeight: place.maxHeight,
        zIndex: 390,
      }}
      onKeyDown={onKeyDown}
    >
      <div className="flex shrink-0 flex-col gap-2 border-b border-edge px-3 py-2.5">
        <div className="flex min-w-0 items-start gap-2">
          <div className="min-w-0 flex-1">
            <span
              className={cn(
                'block font-semibold uppercase tracking-wide text-accent',
                chromeText.xs,
              )}
            >
              Practice set{session.shuffled ? ' · shuffled' : ''}
            </span>
            <span
              className={cn('block truncate font-semibold text-ink', chromeText.sm)}
              title={title}
            >
              {title}
            </span>
          </div>
          <span className={cn('shrink-0 tabular-nums text-ink3', chromeText.xs)}>
            {planLoaded ? `${doneCount}/${rows.length} done` : `${rows.length} problems`}
          </span>
        </div>
        {planLoaded ? (
          <Meter
            value={doneCount}
            max={Math.max(rows.length, 1)}
            tone={doneCount === rows.length && rows.length > 0 ? 'good' : 'accent'}
            label="Practice set progress"
            height={3}
          />
        ) : null}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            tabIndex={!planLoaded && !session.todoOnly ? -1 : 0}
            type="button"
            aria-pressed={Boolean(session.todoOnly)}
            // Turning it off never needs the plan; turning it on needs its ticks.
            disabled={!planLoaded && !session.todoOnly}
            title={
              planLoaded
                ? 'Page only through problems you have not marked done'
                : session.todoOnly
                  ? 'Waiting for the plan to load — click to page every problem'
                  : 'Open the plan to track what is done'
            }
            onClick={() => setPracticeTodoOnly(!session.todoOnly)}
            className={toggleButton(Boolean(session.todoOnly))}
          >
            <ListChecksIcon className="h-3 w-3" aria-hidden />
            Skip done
          </button>
          <button
            tabIndex={!planLoaded ? -1 : 0}
            type="button"
            aria-pressed={Boolean(session.shuffled)}
            // The plan's own order is only known while the plan is loaded.
            disabled={!planLoaded}
            title={
              !planLoaded
                ? 'Open the plan to change the order'
                : session.shuffled
                  ? 'Back to the plan’s order'
                  : 'Walk the set in a random order'
            }
            onClick={() => setPracticeShuffled(!session.shuffled, planOrder)}
            className={toggleButton(Boolean(session.shuffled))}
          >
            {session.shuffled ? (
              <Undo2Icon className="h-3 w-3" aria-hidden />
            ) : (
              <ShuffleIcon className="h-3 w-3" aria-hidden />
            )}
            {session.shuffled ? 'Plan order' : 'Shuffle'}
          </button>
          {completed ? (
            <button
              tabIndex={!nextTodo ? -1 : 0}
              type="button"
              disabled={!nextTodo}
              onClick={() => nextTodo && onOpen(nextTodo.id)}
              title={nextTodo ? `Next to do: ${nextTodo.title}` : 'Nothing left to do in this set'}
              className={cn(
                'ml-auto inline-flex items-center gap-1 rounded-lg bg-accent px-2 py-1 font-semibold text-[var(--accent-contrast)] shadow-theme-sm transition hover:opacity-90 disabled:opacity-40',
                chromeText.xs,
              )}
            >
              Next to do
              <ArrowRightIcon className="h-3 w-3" aria-hidden />
            </button>
          ) : null}
        </div>
      </div>

      <ul
        ref={listRef}
        role="menu"
        aria-label={`Problems in ${title}`}
        className="min-h-0 flex-1 overflow-y-auto py-1"
      >
        {rows.map((row, position) => {
          const current = row.id === activeItemId;
          const Icon = row.done ? CheckCircle2Icon : current ? CircleDotIcon : CircleIcon;
          return (
            <li key={row.id} role="none">
              <button
                type="button"
                role="menuitem"
                tabIndex={current ? 0 : -1}
                aria-current={current ? 'true' : undefined}
                aria-label={`${position + 1}. ${row.title}${row.done ? ', done' : ''}${row.locked ? ', locked' : ''}${current ? ', open now' : ''}`}
                onClick={() => {
                  if (current) {
                    onClose({ restoreFocus: true });
                    return;
                  }
                  onOpen(row.id);
                }}
                className={cn(
                  'flex w-full min-w-0 items-center gap-2 px-3 py-1.5 text-left transition-colors focus:outline-none focus-visible:bg-panel2',
                  current ? 'bg-accent/10' : 'hover:bg-panel2',
                )}
              >
                <span
                  className={cn('w-5 shrink-0 text-right tabular-nums text-ink3', chromeText.xs)}
                >
                  {position + 1}
                </span>
                <Icon
                  aria-hidden
                  className={cn(
                    'h-3.5 w-3.5 shrink-0',
                    row.done ? 'text-good' : current ? 'text-accent' : 'text-ink3',
                  )}
                />
                <span
                  className={cn(
                    'min-w-0 flex-1 truncate',
                    chromeText.sm,
                    current ? 'font-semibold text-ink' : row.done ? 'text-ink3' : 'text-ink2',
                  )}
                >
                  {row.title}
                </span>
                {row.locked ? (
                  <LockIcon aria-hidden className="h-3 w-3 shrink-0 text-ink3" />
                ) : null}
                {row.difficulty ? (
                  <DifficultyChip difficulty={row.difficulty} className="shrink-0" />
                ) : null}
              </button>
            </li>
          );
        })}
      </ul>

      <div className="flex shrink-0 items-center gap-2 border-t border-edge px-3 py-2">
        {session.planId ? (
          <button
            tabIndex={0}
            type="button"
            onClick={() => {
              onClose({ restoreFocus: false });
              requestPlanOpen(session.planId!);
              enterPlans();
            }}
            className={cn(
              'rounded-lg px-1.5 py-0.5 font-medium text-ink2 transition-colors hover:bg-panel2 hover:text-ink',
              chromeText.xs,
            )}
          >
            Back to plan
          </button>
        ) : null}
        <button
          tabIndex={0}
          type="button"
          onClick={() => {
            clearGalleryPagerSession();
            onClose({ restoreFocus: true });
          }}
          title="Stop paging this set; ←/→ step through the problem’s topic again"
          className={cn(
            'ml-auto inline-flex items-center gap-1 rounded-lg px-1.5 py-0.5 text-ink3 transition-colors hover:bg-panel2 hover:text-ink',
            chromeText.xs,
          )}
        >
          <LogOutIcon className="h-3 w-3" aria-hidden />
          Leave set
        </button>
      </div>
    </div>,
    document.body,
  );
}
