/**
 * Facilitator (host) controls: the reveal / revote / next-story flow, a shared
 * timer with presets (30s / 1m / 2m), the auto-reveal toggle, and the 3·2·1
 * reveal-flourish toggle. Deck choice lives in the hand panel (`HandPanel`).
 * Guests never see this — they only vote.
 */
import { useRef, useState } from 'react';
import {
  BellIcon,
  EyeIcon,
  RotateCcwIcon,
  SkipForwardIcon,
  SparklesIcon,
  TimerIcon,
  ZapIcon,
} from 'lucide-react';
import { cn } from '@/lib/utils/cn';
import { usePokerStrings } from '../strings';
import { TouchButton } from '../chrome';

const TIMER_PRESETS = [30, 60, 120] as const;
const presetLabel = (s: number) => (s % 60 === 0 ? `${s / 60}m` : `${s}s`);

export function FacilitatorBar({
  revealed,
  canReveal,
  countingDown,
  hasTimer,
  autoReveal,
  revealFlair,
  hasNextStory,
  canNudge,
  onNudge,
  onReveal,
  onReset,
  onNextStory,
  onStartTimer,
  onCancelTimer,
  onToggleAutoReveal,
  onToggleRevealFlair,
}: {
  revealed: boolean;
  canReveal: boolean;
  countingDown: boolean;
  hasTimer: boolean;
  autoReveal: boolean;
  revealFlair: boolean;
  hasNextStory: boolean;
  canNudge?: boolean;
  onNudge?: () => void;
  onReveal: () => void;
  onReset: () => void;
  onNextStory: () => void;
  onStartTimer: (seconds: number) => void;
  onCancelTimer: () => void;
  onToggleAutoReveal: () => void;
  onToggleRevealFlair: () => void;
}) {
  const t = usePokerStrings();
  const [timerOpen, setTimerOpen] = useState(false);
  const timerWrap = useRef<HTMLDivElement>(null);

  return (
    <div className="flex flex-col gap-2 rounded-2xl border border-white/60 bg-white/72 p-2 shadow-[0_14px_40px_rgba(15,23,42,0.1)] backdrop-blur dark:border-white/10 dark:bg-slate-950/60">
      {/* Actions */}
      <div className="flex flex-wrap items-center gap-1.5">
        {!revealed ? (
          <>
            <TouchButton
              variant="primary"
              size="md"
              icon={<EyeIcon className="h-4 w-4" />}
              disabled={!canReveal || countingDown}
              onClick={onReveal}
              className="flex-1"
            >
              {countingDown
                ? t.poker.revealingSoon
                : canReveal
                  ? t.poker.reveal
                  : t.poker.noVotesYet}
            </TouchButton>
            {onNudge && canNudge ? (
              <TouchButton
                variant="accentSoft"
                size="md"
                icon={<BellIcon className="h-4 w-4 text-amber-600 dark:text-amber-400" />}
                onClick={onNudge}
                title="Nudge unvoted participants"
              >
                Nudge
              </TouchButton>
            ) : null}
          </>
        ) : (
          <>
            <TouchButton
              variant="ghost"
              size="md"
              icon={<RotateCcwIcon className="h-4 w-4" />}
              onClick={onReset}
              className="flex-1"
            >
              {t.poker.revote}
            </TouchButton>
            <TouchButton
              variant="primary"
              size="md"
              icon={<SkipForwardIcon className="h-4 w-4 rtl:rotate-180" />}
              onClick={onNextStory}
              disabled={!hasNextStory}
              className="flex-1"
            >
              {t.poker.nextStory}
            </TouchButton>
          </>
        )}

        {!revealed ? (
          <div
            ref={timerWrap}
            className="relative"
            onKeyDown={(e) => {
              if (e.key === 'Escape' && timerOpen) {
                e.stopPropagation();
                setTimerOpen(false);
              }
            }}
          >
            <TouchButton
              variant={hasTimer ? 'bad' : 'ghost'}
              size="md"
              icon={<TimerIcon className="h-4 w-4" />}
              disabled={countingDown}
              aria-expanded={hasTimer ? undefined : timerOpen}
              onClick={() => {
                if (hasTimer) onCancelTimer();
                else setTimerOpen((v) => !v);
              }}
            >
              {hasTimer ? t.poker.cancelTimer : t.poker.timerLabel}
            </TouchButton>
            {timerOpen && !hasTimer ? (
              <>
                <div
                  className="fixed inset-0 z-30"
                  onClick={() => setTimerOpen(false)}
                  aria-hidden
                />
                <div className="absolute bottom-[calc(100%+0.4rem)] end-0 z-40 flex gap-1.5 rounded-2xl border border-white/60 bg-white/95 p-1.5 shadow-[0_18px_50px_rgba(15,23,42,0.25)] backdrop-blur-xl gn-fadein dark:border-white/10 dark:bg-slate-950/95">
                  {TIMER_PRESETS.map((s) => (
                    <button
                      tabIndex={0}
                      key={s}
                      type="button"
                      onClick={() => {
                        onStartTimer(s);
                        setTimerOpen(false);
                      }}
                      className="min-w-11 rounded-xl border border-white/60 bg-white/70 px-2.5 py-1.5 font-mono text-sm font-black text-slate-700 shadow-sm transition hover:border-cyan-300 hover:text-cyan-700 dark:border-white/10 dark:bg-white/5 dark:text-slate-200 dark:hover:border-cyan-300/40"
                    >
                      {presetLabel(s)}
                    </button>
                  ))}
                </div>
              </>
            ) : null}
          </div>
        ) : null}
      </div>

      {/* Toggles */}
      <div className="flex flex-wrap items-center gap-1.5">
        <Toggle
          on={autoReveal}
          onClick={onToggleAutoReveal}
          title={t.poker.autoRevealHint}
          icon={<ZapIcon className={cn('h-3.5 w-3.5', autoReveal && 'fill-current')} />}
          label={t.poker.autoReveal}
        />
        <Toggle
          on={revealFlair}
          onClick={onToggleRevealFlair}
          title={t.poker.revealFlairHint}
          icon={<SparklesIcon className={cn('h-3.5 w-3.5', revealFlair && 'fill-current')} />}
          label={t.poker.revealFlair}
        />
      </div>
    </div>
  );
}

function Toggle({
  on,
  onClick,
  title,
  icon,
  label,
}: {
  on: boolean;
  onClick: () => void;
  title: string;
  icon: React.ReactNode;
  label: string;
}) {
  return (
    <button
      tabIndex={0}
      type="button"
      onClick={onClick}
      aria-pressed={on}
      title={title}
      className={cn(
        'inline-flex min-h-10 items-center gap-1.5 rounded-xl border px-2.5 text-xs font-black transition touch-manipulation',
        on
          ? 'border-cyan-300/50 bg-cyan-50/85 text-cyan-800 dark:border-cyan-300/25 dark:bg-cyan-300/10 dark:text-cyan-100'
          : 'border-white/60 bg-white/60 text-slate-400 dark:border-white/10 dark:bg-white/5',
      )}
    >
      {icon}
      {label}
    </button>
  );
}
