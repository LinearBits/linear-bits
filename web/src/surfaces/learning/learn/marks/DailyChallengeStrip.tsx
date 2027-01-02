import { useCallback, useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  CalendarDaysIcon,
  CheckCircle2Icon,
  ChevronLeftIcon,
  ChevronRightIcon,
  FlameIcon,
  PlayIcon,
  XIcon,
} from 'lucide-react';
import { useCatalog } from '@/content/catalogLive';
import type { Catalog } from '@/content/catalog';
import type { Item } from '@/content/types';
import { useDailyChallengeView } from '@/hooks/useDailyChallengeView';
import { cn } from '@/lib/utils/cn';
import { createScrollMovementGuard } from '@/lib/utils/scrollDidMove';
import { useFocusTrap } from '@/lib/utils/useFocusTrap';
import {
  dailyChallengeDayKey,
  useDailyChallenge,
  type DailyChallengeDay,
} from '@/store/persistence/dailyChallenge';
import { useProgressStats } from '@/store/persistence/progress';

const WEEKDAYS = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'] as const;
const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
] as const;

function utcDaySeed(now: Date): number {
  const days = Math.floor(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) / 86_400_000,
  );
  let x = (days ^ 0x5f3759df) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b) >>> 0;
  x = Math.imul(x ^ (x >>> 16), 0x45d9f3b) >>> 0;
  return (x ^ (x >>> 16)) >>> 0;
}

/**
 * Deterministic UTC daily problem fallback open to Guest, Free, and Pro viewers.
 * Prefers open/Easy problems when `isBlocked` marks Pro problems unavailable.
 */
function pickFallbackDailyProblem(
  catalog: Catalog,
  masteredIds: ReadonlySet<string>,
  isBlocked?: (id: string) => boolean,
  now = new Date(),
): Item | undefined {
  const problems = catalog.items.filter((item) => item.kind === 'problem' && !isBlocked?.(item.id));
  const pool = problems.filter((item) => !masteredIds.has(item.id));
  const candidates = pool.length > 0 ? pool : problems;
  if (candidates.length === 0) return undefined;
  return candidates[utcDaySeed(now) % candidates.length];
}

interface CalendarCell {
  readonly dateKey: string;
  readonly day: number;
  readonly isToday: boolean;
  readonly isFuture: boolean;
  readonly record?: DailyChallengeDay;
}

function buildMonthGrid(
  year: number,
  monthZero: number,
  todayKey: string,
  daysMap: Readonly<Record<string, DailyChallengeDay>>,
): { leadingBlanks: number; cells: CalendarCell[]; solvedInMonth: number; elapsedDays: number } {
  const firstDay = new Date(Date.UTC(year, monthZero, 1));
  const leadingBlanks = firstDay.getUTCDay();
  const daysInMonth = new Date(Date.UTC(year, monthZero + 1, 0)).getUTCDate();
  const cells: CalendarCell[] = [];
  let solvedInMonth = 0;
  let elapsedDays = 0;

  for (let d = 1; d <= daysInMonth; d += 1) {
    const dt = new Date(Date.UTC(year, monthZero, d));
    const dateKey = dailyChallengeDayKey(dt);
    const isToday = dateKey === todayKey;
    const isFuture = dateKey > todayKey;
    const record = daysMap[dateKey];
    if (!isFuture) elapsedDays += 1;
    if (record?.completed) solvedInMonth += 1;
    cells.push({
      dateKey,
      day: d,
      isToday,
      isFuture,
      ...(record ? { record } : {}),
    });
  }
  return { leadingBlanks, cells, solvedInMonth, elapsedDays };
}

export interface DailyChallengeStripProps {
  onOpenProblem: (itemId: string) => void;
  isPracticeBlocked?: (itemId: string) => boolean;
  compact?: boolean;
  className?: string;
}

/**
 * Daily Challenge (POTD) strip + Monthly Calendar Popover.
 * Surfaces the 400-day `dailyChallenge` history directly in the Library,
 * Practice Hub, and Dashboard for Guest, Free, and Pro learners alike.
 */
export function DailyChallengeStrip({
  onOpenProblem,
  isPracticeBlocked,
  compact = false,
  className,
}: DailyChallengeStripProps) {
  const { catalog } = useCatalog();
  const stats = useProgressStats();
  const dailyStore = useDailyChallenge();

  const masteredIds = useMemo(() => {
    const set = new Set<string>();
    for (const [id, st] of Object.entries(stats)) {
      if (st?.mastered || st?.runPassed) set.add(id);
    }
    return set;
  }, [stats]);

  const fallback = useMemo(
    () => pickFallbackDailyProblem(catalog, masteredIds, isPracticeBlocked),
    [catalog, isPracticeBlocked, masteredIds],
  );

  const daily = useDailyChallengeView(
    fallback?.id,
    useCallback(
      (id: string) => Boolean(catalog.getItem(id)) && !isPracticeBlocked?.(id),
      [catalog, isPracticeBlocked],
    ),
  );

  const dailyItem = useMemo(
    () => (daily.itemId ? catalog.getItem(daily.itemId) : fallback),
    [catalog, daily.itemId, fallback],
  );

  const [calendarOpen, setCalendarOpen] = useState(false);
  const [monthOffset, setMonthOffset] = useState(0);
  const [position, setPosition] = useState({ left: 12, top: 12 });
  const triggerRef = useRef<HTMLButtonElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const dialogTitleId = useId();
  const closeCalendar = useCallback(() => setCalendarOpen(false), []);

  const { viewYear, viewMonth } = useMemo(() => {
    const [y, m] = daily.date.split('-').map(Number);
    const base = new Date(Date.UTC(y || 2026, (m || 1) - 1 + monthOffset, 1));
    return { viewYear: base.getUTCFullYear(), viewMonth: base.getUTCMonth() };
  }, [daily.date, monthOffset]);

  const monthGrid = useMemo(
    () => buildMonthGrid(viewYear, viewMonth, daily.date, dailyStore.days),
    [daily.date, dailyStore.days, viewMonth, viewYear],
  );

  useLayoutEffect(() => {
    if (!calendarOpen) return;
    const anchor = triggerRef.current?.getBoundingClientRect();
    const panel = panelRef.current?.getBoundingClientRect();
    if (!anchor || !panel) return;
    const left = Math.max(
      12,
      Math.min(anchor.right - panel.width, window.innerWidth - panel.width - 12),
    );
    const top = Math.max(12, Math.min(anchor.bottom + 8, window.innerHeight - panel.height - 12));
    setPosition({ left, top });
  }, [calendarOpen, monthOffset]);

  useEffect(() => {
    if (!calendarOpen) return;
    const onOutside = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!panelRef.current?.contains(target) && !triggerRef.current?.contains(target)) {
        closeCalendar();
      }
    };
    const scrollMoved = createScrollMovementGuard([triggerRef.current, panelRef.current]);
    const onScroll = (event: Event) => {
      if (panelRef.current?.contains(event.target as Node)) return;
      if (scrollMoved(event)) closeCalendar();
    };
    window.addEventListener('pointerdown', onOutside);
    window.addEventListener('scroll', onScroll, { capture: true, passive: true });
    window.addEventListener('resize', closeCalendar, { passive: true });
    return () => {
      window.removeEventListener('pointerdown', onOutside);
      window.removeEventListener('scroll', onScroll, true);
      window.removeEventListener('resize', closeCalendar);
    };
  }, [calendarOpen, closeCalendar]);

  useFocusTrap(calendarOpen, panelRef, { onEscape: closeCalendar, restoreFocusRef: triggerRef });

  if (!dailyItem) return null;

  const diffTone =
    dailyItem.difficulty === 'Easy'
      ? 'text-good bg-good/10 border-good/25'
      : dailyItem.difficulty === 'Hard'
        ? 'text-bad bg-bad/10 border-bad/25'
        : 'text-warn bg-warn/10 border-warn/25';

  return (
    <div
      data-testid="daily-challenge-strip"
      className={cn(
        'flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-edge bg-panel px-3 py-2',
        compact ? 'text-xs' : 'text-sm',
        className,
      )}
    >
      <div className="@container flex min-w-[min(100%,18rem)] flex-1 flex-wrap items-center gap-x-2 gap-y-1">
        <span
          className={cn(
            'inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-xs font-semibold uppercase tracking-wider',
            daily.completedToday
              ? 'border-good/30 bg-good/12 text-good'
              : 'border-accent/30 bg-accent/10 text-accent',
          )}
        >
          {daily.completedToday ? (
            <CheckCircle2Icon className="h-3 w-3" aria-hidden="true" />
          ) : (
            <FlameIcon className="h-3 w-3" aria-hidden="true" />
          )}
          Daily Challenge
        </span>
        <button
          tabIndex={0}
          type="button"
          onClick={() => onOpenProblem(dailyItem.id)}
          className="min-h-[var(--studio-control-h)] min-w-0 text-left text-sm font-semibold wrap-anywhere text-ink transition hover:text-accent hover:underline @max-md:order-last @max-md:basis-full"
        >
          {dailyItem.title}
        </button>
        {dailyItem.difficulty ? (
          <span
            className={cn(
              'inline-flex shrink-0 rounded-md border px-1.5 py-0.5 font-mono text-xs font-medium',
              diffTone,
            )}
          >
            {dailyItem.difficulty}
          </span>
        ) : null}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          tabIndex={0}
          ref={triggerRef}
          type="button"
          onClick={() => {
            setMonthOffset(0);
            setCalendarOpen((prev) => !prev);
          }}
          aria-haspopup="dialog"
          aria-expanded={calendarOpen}
          data-testid="daily-calendar-trigger"
          className="inline-flex min-h-[var(--studio-control-h)] items-center gap-1.5 rounded-md border border-edge bg-panel2 px-2 py-1 font-mono text-xs text-ink2 transition hover:border-accent/40 hover:text-ink"
          title="Open monthly Daily Challenge calendar"
        >
          <CalendarDaysIcon className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
          <span className="tabular-nums">
            {daily.streak > 0 ? `${daily.streak}d streak` : `${monthGrid.solvedInMonth} this month`}
          </span>
        </button>

        <button
          tabIndex={0}
          type="button"
          onClick={() => onOpenProblem(dailyItem.id)}
          className={cn(
            'inline-flex min-h-[var(--studio-control-h)] items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-semibold transition',
            daily.completedToday
              ? 'border border-edge bg-panel2 text-ink2 hover:text-ink'
              : 'border-0 bg-primary-solid text-primary-solid-foreground shadow-[var(--button-shadow-raised)] hover:bg-primary-solid-hover',
          )}
        >
          <PlayIcon className="h-3 w-3" aria-hidden="true" />
          {daily.completedToday ? 'Revisit' : 'Solve'}
        </button>
      </div>

      {calendarOpen &&
        createPortal(
          <div
            ref={panelRef}
            role="dialog"
            aria-modal="false"
            aria-labelledby={dialogTitleId}
            data-testid="daily-calendar-popover"
            className="fixed z-[var(--z-popover)] max-h-[calc(100dvh-24px)] w-80 max-w-[calc(100vw-24px)] overflow-y-auto overscroll-contain rounded-lg border border-edge bg-panel p-3.5 text-ink shadow-[var(--shadow-floating)]"
            style={position}
            onClick={(e) => e.stopPropagation()}
          >
            <div className="mb-3 flex items-center justify-between gap-2">
              <div>
                <div className="font-mono text-xs font-semibold uppercase tracking-wider text-accent">
                  Daily Challenge Calendar
                </div>
                <h2 id={dialogTitleId} className="m-0 text-sm font-semibold text-ink">
                  {MONTH_NAMES[viewMonth]} {viewYear}
                </h2>
              </div>
              <div className="flex items-center gap-1">
                <button
                  tabIndex={0}
                  type="button"
                  aria-label="Previous month"
                  onClick={() => setMonthOffset((n) => n - 1)}
                  className="rounded-md p-1 text-ink3 transition hover:bg-panel2 hover:text-ink"
                >
                  <ChevronLeftIcon className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  tabIndex={0}
                  type="button"
                  aria-label="Next month"
                  disabled={monthOffset >= 0}
                  onClick={() => setMonthOffset((n) => Math.min(0, n + 1))}
                  className="rounded-md p-1 text-ink3 transition hover:bg-panel2 hover:text-ink disabled:opacity-30"
                >
                  <ChevronRightIcon className="h-4 w-4" aria-hidden="true" />
                </button>
                <button
                  tabIndex={0}
                  type="button"
                  aria-label="Close calendar"
                  onClick={closeCalendar}
                  className="rounded-md p-1 text-ink3 transition hover:bg-panel2 hover:text-ink"
                >
                  <XIcon className="h-4 w-4" aria-hidden="true" />
                </button>
              </div>
            </div>

            <div className="mb-2 grid grid-cols-7 gap-1 text-center font-mono text-xs font-semibold text-ink3">
              {WEEKDAYS.map((wd) => (
                <div key={wd}>{wd}</div>
              ))}
            </div>

            <div className="grid grid-cols-7 gap-1 text-center font-mono text-xs">
              {Array.from({ length: monthGrid.leadingBlanks }).map((_, i) => (
                <div key={`blank-${i}`} aria-hidden="true" />
              ))}
              {monthGrid.cells.map((cell) => {
                const completed = cell.record?.completed === true;
                const clickableItemId = cell.isToday ? dailyItem.id : cell.record?.itemId;
                const canClick = Boolean(clickableItemId && !cell.isFuture);
                return (
                  <button
                    tabIndex={!canClick ? -1 : 0}
                    key={cell.dateKey}
                    type="button"
                    disabled={!canClick}
                    onClick={() => {
                      if (!clickableItemId) return;
                      closeCalendar();
                      onOpenProblem(clickableItemId);
                    }}
                    title={
                      completed
                        ? `${cell.dateKey}: Completed`
                        : cell.isToday
                          ? `${cell.dateKey}: Today — ${dailyItem.title}`
                          : cell.record?.itemId
                            ? `${cell.dateKey}: Open challenge`
                            : cell.dateKey
                    }
                    className={cn(
                      'relative flex h-8 w-full items-center justify-center rounded-lg tabular-nums transition',
                      completed
                        ? 'bg-good/18 font-semibold text-good'
                        : cell.isToday
                          ? 'border border-accent bg-accent/12 font-semibold text-accent'
                          : cell.isFuture
                            ? 'text-ink3'
                            : 'text-ink2 hover:bg-panel2',
                      !canClick && 'cursor-default',
                    )}
                  >
                    <span>{cell.day}</span>
                    {completed ? (
                      <span
                        className="absolute bottom-0.5 h-1 w-1 rounded-full bg-good"
                        aria-hidden="true"
                      />
                    ) : null}
                  </button>
                );
              })}
            </div>

            <div className="mt-3 space-y-1.5 border-t border-edge pt-2.5 text-xs">
              <div className="flex items-center justify-between text-ink2">
                <span className="inline-flex items-center gap-1">
                  <FlameIcon className="h-3.5 w-3.5 text-warn" aria-hidden="true" />
                  Current streak
                </span>
                <strong className="font-mono tabular-nums text-ink">{daily.streak} days</strong>
              </div>
              <div className="flex items-center justify-between text-ink3">
                <span>Monthly badge progress</span>
                <span className="font-mono tabular-nums text-ink2">
                  {monthGrid.solvedInMonth}/{Math.max(1, monthGrid.elapsedDays)} days
                </span>
              </div>
              <div className="h-1.5 overflow-hidden rounded-full bg-panel2" aria-hidden="true">
                <div
                  className="h-full rounded-full bg-good transition-all"
                  style={{
                    width: `${Math.min(100, Math.round((monthGrid.solvedInMonth / Math.max(1, monthGrid.cells.length)) * 100))}%`,
                  }}
                />
              </div>
            </div>
          </div>,
          document.body,
        )}
    </div>
  );
}
