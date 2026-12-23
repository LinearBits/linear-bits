/**
 * Live Type-along stats (progress / wpm / accuracy / misses) as a floating HUD
 * over the typing surface. Reads the shared session store by session id.
 * Icon-led metrics — big tabular values, icon-only captions for a clean HUD.
 *
 * Several togglable HUD features layer on here (all off by default so the HUD
 * stays quiet): a Calm-HUD pressure level that softens or hides competitive
 * tiles, a Confidence Ribbon that reframes misses as a clean-lines streak, an
 * on-pace PB projection pill, and a live WPM sparkline.
 */
import { memo, useEffect, useMemo, useState, type ReactNode } from 'react';
import {
  ActivityIcon,
  CircleXIcon,
  GaugeIcon,
  PercentIcon,
  RibbonIcon,
  TargetIcon,
  TrophyIcon,
  ZapIcon,
  type LucideIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { countMeaningful } from '@linearbits/typealong/typeAlongEngine';
import { runProgressTotals } from '@linearbits/typealong/typeAlongUnitProgress';
import {
  consistencyPct,
  getSession,
  now,
  useTypeAlongPrefs,
  useTypeAlongSession,
  wpmOf,
} from '@/store/typealong/typeAlongSession';
import { loadBest } from '@/store/typealong/typeAlongStats';
import { typeAlongStatsKey } from '@/store/typealong/typeAlongSession';
import { completionPercent } from '@/lib/utils/completionPercent';

type LineBounds = readonly { start: number; end: number }[];

// The source is fixed for a whole run, so its line table is built once.
let lineBoundsCache: { source: string; bounds: LineBounds } | null = null;

function lineBoundsOf(source: string): LineBounds {
  if (lineBoundsCache?.source === source) return lineBoundsCache.bounds;
  const bounds: { start: number; end: number }[] = [];
  let start = 0;
  for (let i = 0; i <= source.length; i++) {
    if (i === source.length || source[i] === '\n') {
      bounds.push({ start, end: i });
      start = i + 1;
    }
  }
  lineBoundsCache = { source, bounds };
  return bounds;
}

/** Index of the last line starting at or before `offset`. */
function lineAt(bounds: LineBounds, offset: number): number {
  let lo = 0;
  let hi = bounds.length - 1;
  while (lo < hi) {
    const mid = (lo + hi + 1) >> 1;
    if (bounds[mid]!.start <= offset) lo = mid;
    else hi = mid - 1;
  }
  return lo;
}

/** Count of clean (zero-mistake) completed lines in a row, ending at the caret. */
export function cleanLineStreak(
  source: string,
  cursor: number,
  mistakeIndex: Record<number, number>,
  commentMask?: readonly boolean[],
  /** Where the run began: lines before it were never typed, so never clean. */
  start = 0,
): number {
  const bounds = lineBoundsOf(source);
  // Bucket each miss by line once, instead of scanning every miss per line.
  const dirtyLines = new Set<number>();
  for (const key of Object.keys(mistakeIndex)) {
    const miss = Number(key);
    const li = lineAt(bounds, miss);
    const ln = bounds[li]!;
    if (miss >= ln.start && miss < ln.end) dirtyLines.add(li);
  }
  let streak = 0;
  for (let li = bounds.length - 1; li >= 0; li--) {
    const ln = bounds[li]!;
    if (ln.end >= cursor) continue; // current or not-yet-typed line
    if (ln.end <= start) break; // before the run's first line
    if (countMeaningful(source, ln.end, commentMask, ln.start) === 0) continue; // blank/comment
    if (dirtyLines.has(li)) break;
    streak++;
  }
  return streak;
}

const HUD_TICK_MS = 400;
const TRAIL_SAMPLE_MS = 700;
const TRAIL_MAX_SAMPLES = 48;

/**
 * One interval for a running HUD. It refreshes live WPM / pace, and while the
 * sparkline is shown (`liveGraph`) it appends a sample once TRAIL_SAMPLE_MS
 * has passed.
 */
function useRunTicker(
  sessionId: string,
  running: boolean,
  liveGraph: boolean,
  resets: number,
): number[] {
  const [, setTick] = useState(0);
  const [trail, setTrail] = useState<number[]>([]);
  useEffect(() => {
    if (!running) return;
    if (liveGraph) setTrail([]);
    let sampledAt = now();
    const id = window.setInterval(() => {
      if (document.hidden) return;
      setTick((tick) => tick + 1);
      if (!liveGraph) return;
      const at = now();
      if (at - sampledAt < TRAIL_SAMPLE_MS) return;
      sampledAt = at;
      const s = getSession(sessionId);
      if (!s || s.runAcc.startedAt == null) return;
      const cur = countMeaningful(
        s.state.source,
        s.state.cursor,
        s.state.commentMask,
        s.state.start,
      );
      const typed = s.summary
        ? s.runAcc.typedChars
        : s.runAcc.typedChars + Math.max(0, cur - s.state.jumped);
      const secs = (at - s.runAcc.startedAt) / 1000;
      setTrail((t) => [...t, wpmOf(typed, secs)].slice(-TRAIL_MAX_SAMPLES));
    }, HUD_TICK_MS);
    return () => window.clearInterval(id);
  }, [running, sessionId, liveGraph, resets]);
  return trail;
}

/** A tiny WPM curve with a marker at the personal best. */
const WpmSparkline = memo(function WpmSparkline({
  samples,
  best,
}: {
  samples: number[];
  best: number | null;
}) {
  if (samples.length < 2) return null;
  const w = 46;
  const h = 16;
  const max = Math.max(...samples, best ?? 0, 1);
  const pts = samples
    .map((v, i) => {
      const x = (i / (samples.length - 1)) * w;
      const y = h - (v / max) * h;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    })
    .join(' ');
  const bestY = best ? h - (best / max) * h : null;
  return (
    <svg
      className="tal-header-stats__spark"
      width={w}
      height={h}
      viewBox={`0 0 ${w} ${h}`}
      aria-hidden
      focusable="false"
    >
      {bestY != null && (
        <line x1={0} y1={bestY} x2={w} y2={bestY} className="tal-header-stats__spark-best" />
      )}
      <polyline points={pts} className="tal-header-stats__spark-line" />
    </svg>
  );
});

export function TypeAlongHeaderStats({
  sessionId,
  className,
}: {
  sessionId: string;
  className?: string;
}) {
  const session = useTypeAlongSession(sessionId);
  const prefs = useTypeAlongPrefs();

  const running = !!session && session.runAcc.startedAt !== null && !session.summary;
  const trail = useRunTicker(sessionId, running, prefs.liveGraph, session?.runAcc.resets ?? 0);

  const best = useMemo(
    () =>
      session && session.inputs.savePersonalization !== false
        ? loadBest(session.inputs.itemId, typeAlongStatsKey(session.inputs))
        : null,
    // Recompute only when the identity/records that change the best actually change.
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      session?.inputs.itemId,
      session?.inputs.langIdx,
      session?.inputs.variantKey,
      session?.inputs.savePersonalization,
      session?.summary,
      session?.statsVersion,
    ],
  );

  // Opt-in stat: recomputed when typing moves it, not on every 400ms HUD tick.
  const typing = session?.state;
  const cleanStreak = useMemo(
    () =>
      prefs.confidenceRibbon && typing
        ? cleanLineStreak(
            typing.source,
            typing.cursor,
            typing.mistakeIndex,
            typing.commentMask,
            typing.start,
          )
        : 0,
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [
      prefs.confidenceRibbon,
      typing?.source,
      typing?.cursor,
      typing?.mistakeIndex,
      typing?.commentMask,
      typing?.start,
    ],
  );

  if (!session) return null;

  const { state, summary, runAcc, endedAt } = session;

  // Aggregate across completed stepped units + the current unit so the header
  // tracks the WHOLE solution. In continuous mode there is a single unit and
  // runAcc is empty until completion, so these reduce to the current-unit
  // values; when a run is scored, runAcc already holds the folded totals.
  const { done: progressDone, total: totalMeaningful } = runProgressTotals(session);
  const curMeaningful = countMeaningful(state.source, state.cursor, state.commentMask, state.start);
  const pct = totalMeaningful === 0 ? 100 : completionPercent(progressDone, totalMeaningful);

  const strokes = summary ? runAcc.strokes : runAcc.strokes + state.strokes;
  const mistakes = summary ? runAcc.mistakes : runAcc.mistakes + state.mistakes;
  const acc = strokes + mistakes === 0 ? 100 : completionPercent(strokes, strokes + mistakes);

  const typedSoFar = summary
    ? runAcc.typedChars
    : runAcc.typedChars + Math.max(0, curMeaningful - state.jumped);
  const runSeconds = runAcc.startedAt != null ? ((endedAt ?? now()) - runAcc.startedAt) / 1000 : 0;
  const liveWpm = wpmOf(typedSoFar, runSeconds);
  const vsBest = best ? liveWpm - best.wpm : 0;

  // Calm-HUD pressure: 'calm' hides the competitive speed cluster; 'gentle' keeps
  // it but drops the live ▲/▼ delta flash. Records are still tracked underneath.
  const calm = prefs.calmHud;
  const showSpeed = calm !== 'calm';
  const showDelta = calm === 'off';

  const onPace = best ? liveWpm >= best.wpm : false;
  const consistency = prefs.consistency ? consistencyPct(runAcc.intervals) : null;

  return (
    <div
      className={cn(
        'tal-header-stats nodrag nowheel flex min-w-0 flex-nowrap items-center px-1',
        className,
      )}
      aria-label="Type-along stats"
      onPointerDownCapture={(e) => e.stopPropagation()}
    >
      <Stat
        value={`${pct}%`}
        valueText={`${pct}%`}
        icon={PercentIcon}
        label="Progress"
        title="Progress through the solution"
      />

      {showSpeed && (
        <Stat
          value={
            <span className="inline-flex items-center gap-1">
              {liveWpm}
              {prefs.liveGraph && <WpmSparkline samples={trail} best={best?.wpm ?? null} />}
            </span>
          }
          valueText={`${liveWpm}`}
          icon={GaugeIcon}
          label="WPM"
          title="Words per minute (typed chars)"
        />
      )}

      <Stat
        value={`${acc}%`}
        valueText={`${acc}%`}
        icon={TargetIcon}
        label="Accuracy"
        valueClassName={acc >= 95 ? 'text-good' : acc >= 80 ? 'text-ink' : 'text-bad'}
        {...(acc >= 95 ? { iconClassName: 'text-good' } : {})}
      />

      {prefs.confidenceRibbon ? (
        <Stat
          value={cleanStreak}
          valueText={`${cleanStreak}`}
          icon={RibbonIcon}
          label="Clean lines"
          title="Clean (zero-mistake) lines in a row"
          valueClassName={cleanStreak > 0 ? 'text-good' : 'text-ink'}
          {...(cleanStreak > 0 ? { iconClassName: 'text-good' } : {})}
        />
      ) : (
        <Stat
          value={mistakes}
          valueText={`${mistakes}`}
          icon={CircleXIcon}
          label="Misses"
          valueClassName={mistakes > 0 ? 'text-bad' : 'text-ink'}
          {...(mistakes > 0 ? { iconClassName: 'text-bad' } : {})}
        />
      )}

      {showSpeed && state.combo >= 3 && (
        <Stat
          value={state.combo}
          valueText={`${state.combo}`}
          icon={ZapIcon}
          label="Streak"
          title="Current combo streak"
          valueClassName="text-accent"
          iconClassName="text-accent"
        />
      )}

      {consistency != null && showSpeed && (
        <Stat
          value={`${consistency}%`}
          valueText={`${consistency}%`}
          icon={ActivityIcon}
          label="Rhythm"
          title="Typing consistency — how even your keystroke rhythm is"
          valueClassName={consistency >= 75 ? 'text-good' : 'text-ink'}
          {...(consistency >= 75 ? { iconClassName: 'text-good' } : {})}
        />
      )}

      {showSpeed && best && (
        <Stat
          value={
            <span className="inline-flex items-baseline gap-0.5">
              {best.wpm}
              {showDelta && running && (
                <span
                  className={cn(
                    'tal-header-stats__delta text-[length:var(--fs-2xs)] font-medium',
                    vsBest >= 0 ? 'text-good' : 'text-bad',
                  )}
                >
                  {vsBest >= 0 ? '▲' : '▼'}
                  {Math.abs(vsBest)}
                </span>
              )}
            </span>
          }
          valueText={
            showDelta && running
              ? `${best.wpm}, ${vsBest >= 0 ? 'up' : 'down'} ${Math.abs(vsBest)}`
              : `${best.wpm}`
          }
          icon={TrophyIcon}
          label="Best"
          title="Your best WPM for this problem"
          valueClassName="text-good"
          iconClassName="text-good"
        />
      )}

      {prefs.pbProjection && running && best && showSpeed && (
        <span
          className={cn(
            'tal-header-stats__pace',
            onPace ? 'tal-header-stats__pace--on' : 'tal-header-stats__pace--off',
          )}
          title="Projected finish versus your best, at your current pace"
          aria-label={`${onPace ? 'On pace, up' : 'Behind by'} ${Math.abs(vsBest)}`}
        >
          {onPace ? 'On pace' : 'Behind'} {vsBest >= 0 ? '+' : '−'}
          {Math.abs(vsBest)}
        </span>
      )}
    </div>
  );
}

function Stat({
  value,
  valueText,
  icon: Icon,
  label,
  title,
  valueClassName,
  iconClassName,
}: {
  value: ReactNode;
  valueText: string;
  icon: LucideIcon;
  label: string;
  title?: string;
  valueClassName?: string;
  iconClassName?: string;
}) {
  return (
    <div
      className="tal-header-stats__stat flex flex-col items-center leading-none"
      title={title ?? label}
      aria-label={`${label}: ${valueText}`}
    >
      <span
        className={cn(
          'tal-header-stats__value font-semibold tabular-nums tracking-tight text-ink',
          valueClassName,
        )}
      >
        {value}
      </span>
      <Icon
        className={cn('tal-header-stats__icon shrink-0 text-ink3', iconClassName)}
        strokeWidth={2.25}
        aria-hidden
      />
    </div>
  );
}
