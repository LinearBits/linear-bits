/**
 * Post-reveal analytics: consensus / agreement, the numeric summary, a
 * distribution bar chart in deck order, and one-tap "use this estimate"
 * buttons for the facilitator.
 */
import { useEffect, useState } from 'react';
import {
  ClockIcon,
  PartyPopperIcon,
  PauseIcon,
  PlayIcon,
  RotateCcwIcon,
  ShieldCheckIcon,
  SkipForwardIcon,
  SparklesIcon,
  UsersIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { usePokerStrings } from '../strings';
import { TouchButton, playCue } from '../chrome';
import { agreementLabel, type PokerStats } from '../logic';

const AGREEMENT_STYLE: Record<'good' | 'accent' | 'bad', string> = {
  good: 'from-emerald-400 to-emerald-600',
  accent: 'from-amber-400 to-amber-500',
  bad: 'from-rose-400 to-rose-500',
};

export function ResultsPanel({
  stats,
  numericDeck,
  isHost,
  finalEstimate,
  onAccept,
  nextStoryId,
  onAcceptAndNext,
  onRevoteOutliers,
}: {
  stats: PokerStats;
  numericDeck: boolean;
  isHost: boolean;
  finalEstimate: string | null;
  onAccept: (value: string) => void;
  nextStoryId: string | null;
  onAcceptAndNext: (value: string, nextStoryId: string) => void;
  onRevoteOutliers?: (outlierIds: string[]) => void;
}) {
  const t = usePokerStrings();
  const [debateSeconds, setDebateSeconds] = useState(60);
  const [debateActive, setDebateActive] = useState(false);

  useEffect(() => {
    if (!debateActive) return;
    const timer = window.setInterval(() => setDebateSeconds((prev) => Math.max(0, prev - 1)), 1000);
    return () => window.clearInterval(timer);
  }, [debateActive]);
  useEffect(() => {
    if (!debateActive) return;
    if (debateSeconds <= 0) setDebateActive(false);
    if (debateSeconds <= 3) playCue('alert');
  }, [debateActive, debateSeconds]);

  // A reveal with no votes (e.g. the timer expired before anyone voted).
  if (stats.count === 0) {
    return (
      <div className="rounded-2xl border border-white/60 bg-white/72 p-4 text-center text-sm font-semibold text-slate-500 shadow-sm dark:border-white/10 dark:bg-white/5 dark:text-slate-400">
        {t.poker.noVotesYet}
      </div>
    );
  }

  const label = agreementLabel(stats.consensus, stats.agreement, stats.count);
  const labelText =
    label.key === 'consensus'
      ? t.poker.agreementConsensus
      : label.key === 'strong'
        ? t.poker.agreementStrong
        : label.key === 'mixed'
          ? t.poker.agreementMixed
          : label.key === 'scattered'
            ? t.poker.agreementScattered
            : '';

  const maxCount = Math.max(1, ...stats.distribution.map((d) => d.count));

  // Candidate estimates the facilitator can accept in one tap.
  const candidates = dedupe(
    [stats.consensus ? stats.mode[0] : null, stats.suggested, ...stats.mode].filter(
      (v): v is string => !!v,
    ),
  ).slice(0, 4);
  const recommended = stats.suggested ?? stats.mode[0] ?? null;
  const outlierDebate = stats.outlierDebate;

  return (
    <div className="flex flex-col gap-3">
      {/* Consensus / agreement banner */}
      <div
        className={cn(
          'relative overflow-hidden rounded-2xl border p-3 shadow-sm',
          stats.consensus
            ? 'border-emerald-300/50 bg-emerald-50/85 dark:border-emerald-300/25 dark:bg-emerald-400/10'
            : 'border-white/60 bg-white/72 dark:border-white/10 dark:bg-white/5',
        )}
      >
        {stats.consensus ? (
          <div className="flex items-center gap-2 text-emerald-700 dark:text-emerald-100">
            <PartyPopperIcon className="h-5 w-5" />
            <span className="text-base font-black">{t.poker.consensus}</span>
          </div>
        ) : (
          <div className="flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[length:var(--fs-2xs)] font-black uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
                {t.poker.agreement}
              </span>
              <span className="text-xs font-black text-slate-700 dark:text-slate-200">
                {labelText} · {Math.round(stats.agreement * 100)}%
              </span>
            </div>
            <div className="h-2 overflow-hidden rounded-full bg-slate-950/10 dark:bg-white/10">
              <div
                className={cn('h-full rounded-full bg-gradient-to-r', AGREEMENT_STYLE[label.tone])}
                style={{ width: `${Math.round(stats.agreement * 100)}%` }}
              />
            </div>
          </div>
        )}
      </div>

      {/* Numeric summary */}
      {numericDeck && stats.numericCount > 0 ? (
        <div className="grid grid-cols-3 gap-2">
          <Stat label={t.poker.average} value={fmt(stats.average)} accent />
          <Stat label={t.poker.median} value={fmt(stats.median)} />
          <Stat
            label={t.poker.range}
            value={stats.min === stats.max ? fmt(stats.min) : `${fmt(stats.min)}–${fmt(stats.max)}`}
          />
        </div>
      ) : null}

      {/* Alignment — how tightly the numbers grouped (standard deviation). */}
      {numericDeck && stats.stdDev != null && stats.tightness != null && !stats.consensus ? (
        <div className="flex flex-col gap-1.5 rounded-2xl border border-white/60 bg-white/72 px-3 py-2.5 shadow-sm dark:border-white/10 dark:bg-white/5">
          <div className="flex items-center justify-between gap-2">
            <span className="text-[length:var(--fs-2xs)] font-black uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
              {t.poker.alignment}
            </span>
            <span className="text-xs font-black text-slate-700 dark:text-slate-200">
              {stats.tightness >= 0.66
                ? t.poker.alignmentTight
                : stats.tightness <= 0.34
                  ? t.poker.alignmentLoose
                  : ''}
              <span className="ms-1.5 font-mono font-bold text-slate-400">
                σ {fmt(stats.stdDev)}
              </span>
            </span>
          </div>
          <div className="h-2 overflow-hidden rounded-full bg-slate-950/10 dark:bg-white/10">
            <div
              className={cn(
                'h-full rounded-full bg-gradient-to-r',
                stats.tightness >= 0.66
                  ? 'from-emerald-400 to-emerald-600'
                  : stats.tightness <= 0.34
                    ? 'from-rose-400 to-rose-500'
                    : 'from-amber-400 to-amber-500',
              )}
              style={{ width: `${Math.round(stats.tightness * 100)}%` }}
            />
          </div>
        </div>
      ) : null}

      {/* Outlier Debate & Revote Outliers */}
      {outlierDebate && !stats.consensus ? (
        <div className="flex flex-col gap-2 rounded-2xl border border-amber-300/40 bg-amber-50/85 p-3 shadow-sm dark:border-amber-300/20 dark:bg-amber-500/10">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-1.5 text-xs font-black uppercase tracking-[0.14em] text-amber-800 dark:text-amber-200">
              <ClockIcon className="h-3.5 w-3.5" />
              Outlier Debate
            </div>
            <div className="flex items-center gap-1">
              <span className="font-mono text-xs font-black tabular-nums text-amber-900 dark:text-amber-100">
                {debateSeconds}s
              </span>
              <button
                tabIndex={0}
                type="button"
                onClick={() => {
                  if (!debateActive && debateSeconds <= 0) setDebateSeconds(60);
                  setDebateActive((v) => !v);
                }}
                className="rounded-lg p-1 text-amber-800 transition hover:bg-amber-200/50 dark:text-amber-200 dark:hover:bg-amber-400/20"
                title={debateActive ? 'Pause timer' : 'Start 60s debate timer'}
              >
                {debateActive ? (
                  <PauseIcon className="h-3.5 w-3.5" />
                ) : (
                  <PlayIcon className="h-3.5 w-3.5" />
                )}
              </button>
              <button
                tabIndex={0}
                type="button"
                onClick={() => {
                  setDebateActive(false);
                  setDebateSeconds(60);
                }}
                className="rounded-lg p-1 text-amber-800 transition hover:bg-amber-200/50 dark:text-amber-200 dark:hover:bg-amber-400/20"
                title="Reset timer"
              >
                <RotateCcwIcon className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <p className="text-xs font-medium leading-relaxed text-amber-900 dark:text-amber-100">
            Low ({outlierDebate.lowFace}) & High ({outlierDebate.highFace}) voters: share key
            assumptions before reaching consensus.
          </p>

          {isHost &&
          onRevoteOutliers &&
          outlierDebate.lowVoters.length + outlierDebate.highVoters.length > 0 ? (
            <div className="mt-1 flex items-center justify-between gap-2 border-t border-amber-200/60 pt-2 dark:border-amber-400/20">
              <span className="text-[length:var(--fs-2xs)] font-bold text-amber-800 dark:text-amber-200">
                {outlierDebate.lowVoters.length + outlierDebate.highVoters.length} Outlier Voter
                {outlierDebate.lowVoters.length + outlierDebate.highVoters.length > 1 ? 's' : ''}
              </span>
              <TouchButton
                size="md"
                variant="accentSoft"
                icon={<UsersIcon className="h-3.5 w-3.5" />}
                onClick={() =>
                  onRevoteOutliers([...outlierDebate.lowVoters, ...outlierDebate.highVoters])
                }
              >
                Revote Outliers Only
              </TouchButton>
            </div>
          ) : null}
        </div>
      ) : null}

      {/* Distribution */}
      <div className="rounded-2xl border border-white/60 bg-white/72 p-3 shadow-sm dark:border-white/10 dark:bg-white/5">
        <div className="flex items-center justify-between">
          <span className="text-[length:var(--fs-2xs)] font-black uppercase tracking-[0.16em] text-slate-500 dark:text-slate-400">
            {t.poker.distribution}
          </span>
          {stats.p50 != null ? (
            <span className="font-mono text-[length:var(--fs-2xs)] font-bold text-slate-400">
              p50: {fmt(stats.p50)} {stats.p90 != null ? `· p90: ${fmt(stats.p90)}` : ''}
            </span>
          ) : null}
        </div>

        <div className="mt-2 flex items-end justify-around gap-1.5">
          {stats.distribution.map((d) => {
            const isP50 =
              stats.suggested === d.face ||
              (stats.median != null && String(stats.median) === d.face);
            return (
              <div key={d.face} className="flex min-w-0 flex-1 flex-col items-center gap-1">
                <div className="flex flex-col items-center">
                  {isP50 ? (
                    <span className="rounded bg-cyan-600 px-1 py-0.2 text-[0.6rem] font-black text-white">
                      p50
                    </span>
                  ) : null}
                  <span className="font-mono text-xs font-black tabular-nums text-slate-600 dark:text-slate-300">
                    {d.count}
                  </span>
                </div>
                <div className="flex h-20 w-full items-end justify-center">
                  <div
                    className={cn(
                      'w-full max-w-[2rem] rounded-t-md transition-all',
                      d.special
                        ? 'bg-gradient-to-t from-amber-400 to-amber-300'
                        : isP50
                          ? 'bg-gradient-to-t from-cyan-600 to-cyan-400 ring-2 ring-cyan-400/40'
                          : 'bg-gradient-to-t from-cyan-500 to-cyan-400',
                    )}
                    style={{ height: `${Math.max(8, (d.count / maxCount) * 100)}%` }}
                  />
                </div>
                <span className="w-full truncate text-center font-mono text-xs font-black tabular-nums text-slate-700 dark:text-slate-200">
                  {d.face}
                </span>
              </div>
            );
          })}
        </div>

        {stats.confidenceSummary ? (
          <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2 text-[length:var(--fs-2xs)] font-bold text-slate-500 dark:border-white/10 dark:text-slate-400">
            <span className="flex items-center gap-1">
              <ShieldCheckIcon className="h-3 w-3 text-emerald-600 dark:text-emerald-400" />
              Confidence Rollup
            </span>
            <div className="flex items-center gap-2">
              <span className="text-emerald-600 dark:text-emerald-400 font-mono font-black">
                {stats.confidenceSummary.high} High
              </span>
              <span className="text-cyan-600 dark:text-cyan-400 font-mono font-black">
                {stats.confidenceSummary.med} Med
              </span>
              <span className="text-amber-600 dark:text-amber-400 font-mono font-black">
                {stats.confidenceSummary.low} Low
              </span>
            </div>
          </div>
        ) : null}
      </div>

      {/* Facilitator: accept an estimate */}
      {isHost && candidates.length ? (
        <div className="flex flex-col gap-2 rounded-2xl border border-cyan-300/35 bg-cyan-50/70 p-3 dark:border-cyan-300/20 dark:bg-cyan-300/10">
          <div className="flex items-center justify-between text-[length:var(--fs-2xs)] font-black uppercase tracking-[0.16em] text-cyan-800 dark:text-cyan-100">
            <span className="flex items-center gap-1.5">
              <SparklesIcon className="h-3.5 w-3.5 text-cyan-600 dark:text-cyan-300" />
              {t.poker.suggested}
            </span>
            {recommended ? (
              <span className="rounded-full bg-cyan-600/15 px-2 py-0.5 text-[0.68rem] font-bold text-cyan-700 dark:text-cyan-300">
                Recommended: {recommended}
              </span>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-2">
            {candidates.map((v) => (
              <TouchButton
                key={v}
                size="md"
                variant={finalEstimate === v ? 'good' : 'accentSoft'}
                onClick={() => onAccept(v)}
              >
                {t.poker.useValue(v)}
              </TouchButton>
            ))}
          </div>
          {recommended && nextStoryId ? (
            <TouchButton
              size="md"
              variant="primary"
              icon={<SkipForwardIcon className="h-4 w-4 rtl:rotate-180" />}
              className="w-full"
              onClick={() => onAcceptAndNext(recommended, nextStoryId)}
            >
              {t.poker.useAndNext(recommended)}
            </TouchButton>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function Stat({ label, value, accent }: { label: string; value: string; accent?: boolean }) {
  return (
    <div
      className={cn(
        'flex flex-col items-center gap-0.5 rounded-2xl border p-2.5 text-center shadow-sm',
        accent
          ? 'border-cyan-300/40 bg-cyan-50/85 dark:border-cyan-300/20 dark:bg-cyan-300/10'
          : 'border-white/60 bg-white/72 dark:border-white/10 dark:bg-white/5',
      )}
    >
      <span className="text-[length:var(--fs-2xs)] font-black uppercase tracking-[0.14em] text-slate-500 dark:text-slate-400">
        {label}
      </span>
      <span
        className={cn(
          'font-mono text-xl font-black tabular-nums',
          accent ? 'text-cyan-700 dark:text-cyan-200' : 'text-slate-800 dark:text-slate-100',
        )}
      >
        {value}
      </span>
    </div>
  );
}

function fmt(n: number | null): string {
  if (n == null) return '—';
  return Number.isInteger(n) ? String(n) : n.toFixed(1);
}

function dedupe(arr: string[]): string[] {
  return [...new Set(arr)];
}
