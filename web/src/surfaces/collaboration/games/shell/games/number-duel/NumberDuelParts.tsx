import { useRef } from 'react';
import { ArrowDownIcon, ArrowUpIcon, Loader2Icon, MinusIcon, PlusIcon } from 'lucide-react';
import { focusRing } from '@linearbits/sdk/ui';
import { TurnBadge } from '../../ui/gamesUi';
import { Avatar } from '../../../design/components/Avatar';
import { cn } from '@linearbits/shared/ui/cn';
import { BRAND_INK, BRAND_TILE, EYEBROW, MATCH_TONE, TAP_MOTION, TILE } from '../shared/chrome';
import { useReclaimFocus } from '../shared/a11y';
import { clampNumber, MAX_NUMBER, MIN_NUMBER, narrowedRange, type HeatLevel } from './logic';
import type { NumberDuelStrings } from './strings';
import type { Attempt, NdPhase } from './useNumberDuelGame';

const DIAL_STEP = cn(
  focusRing,
  TAP_MOTION,
  TILE,
  'grid h-10 w-10 place-items-center rounded-full border text-ink2 shadow-sm hover:bg-panel2 hover:text-ink active:scale-95',
);

const HEAT_STYLE: Record<HeatLevel, { text: string; ring: string; bar: string }> = {
  burning: {
    text: 'text-red-600 dark:text-red-200',
    ring: 'border-red-300/45 bg-red-50/85 text-red-700 dark:border-red-400/25 dark:bg-red-500/10 dark:text-red-200',
    bar: 'bg-red-500',
  },
  hot: {
    text: 'text-orange-600 dark:text-orange-200',
    ring: 'border-orange-300/45 bg-orange-50/85 text-orange-700 dark:border-orange-300/20 dark:bg-orange-300/10 dark:text-orange-100',
    bar: 'bg-orange-500',
  },
  warm: {
    text: 'text-amber-700 dark:text-amber-200',
    ring: 'border-amber-300/45 bg-amber-50/85 text-amber-800 dark:border-amber-300/20 dark:bg-amber-300/10 dark:text-amber-100',
    bar: 'bg-amber-500',
  },
  cold: {
    text: 'text-sky-600 dark:text-sky-200',
    ring: 'border-sky-300/45 bg-sky-50/85 text-sky-700 dark:border-sky-300/20 dark:bg-sky-300/10 dark:text-sky-100',
    bar: 'bg-sky-500',
  },
  freezing: {
    text: 'text-blue-600 dark:text-blue-200',
    ring: 'border-blue-300/45 bg-blue-50/85 text-blue-700 dark:border-blue-300/20 dark:bg-blue-300/10 dark:text-blue-100',
    bar: 'bg-blue-500',
  },
};

export function PhaseHeader({
  round,
  total,
  amKeeper,
  peerName,
  phase,
  strings,
}: {
  round: number;
  total: number;
  amKeeper: boolean;
  peerName: string;
  phase: NdPhase;
  strings: NumberDuelStrings;
}) {
  if (phase === 'waitingKeeper') {
    return <span className={cn('text-center', EYEBROW)}>{strings.roundOf(round, total)}</span>;
  }
  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      <span className={EYEBROW}>{strings.roundOf(round, total)}</span>
      <TurnBadge tone={amKeeper ? 'peer' : 'you'}>
        {amKeeper ? strings.peerGuessing(peerName) : strings.youGuessing}
      </TurnBadge>
    </div>
  );
}

/** Continuous hot/cold proximity meter for the guesser's latest attempt. */
export function HeatStrip({ attempt, strings }: { attempt: Attempt; strings: NumberDuelStrings }) {
  const style = HEAT_STYLE[attempt.heat];
  return (
    <div className="flex items-center gap-2">
      <span className={cn('shrink-0', EYEBROW)}>{strings.proximity}</span>
      <div className="h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-ink/10 shadow-inner">
        <div
          className={cn(
            'h-full rounded-full transition-[width] duration-300 motion-reduce:transition-none',
            style.bar,
          )}
          style={{ width: `${Math.round(attempt.frac * 100)}%` }}
        />
      </div>
      <span className={cn('shrink-0 text-xs font-black', style.text)}>
        {strings.heat[attempt.heat]}
      </span>
    </div>
  );
}

export function RangeTrack({ attempts, dialed }: { attempts: Attempt[]; dialed?: number }) {
  const { min, max } = narrowedRange(attempts);
  const span = MAX_NUMBER - MIN_NUMBER;
  const start = ((min - MIN_NUMBER) / span) * 100;
  const width = ((max - min) / span) * 100;
  const marker = dialed != null ? ((clampNumber(dialed) - MIN_NUMBER) / span) * 100 : null;
  return (
    <div>
      <div className="relative h-2.5 w-full rounded-full bg-ink/10 shadow-inner">
        <div
          className="absolute top-0 h-full rounded-full bg-gradient-to-r from-blue-400 via-cyan-400 to-indigo-500 transition-all duration-300 motion-reduce:transition-none rtl:bg-gradient-to-l"
          style={{ insetInlineStart: `${start}%`, width: `${Math.max(width, 1.5)}%` }}
        />
        {marker != null && (
          <div
            className="absolute top-1/2 h-4 w-1 -translate-x-1/2 -translate-y-1/2 rounded-full bg-ink shadow-sm rtl:translate-x-1/2"
            style={{ insetInlineStart: `${marker}%` }}
            aria-hidden
          />
        )}
      </div>
      <div className="mt-1 flex justify-between font-mono text-[length:var(--fs-2xs)] font-black tabular-nums text-ink3">
        <span>{min}</span>
        <span>{max}</span>
      </div>
    </div>
  );
}

export function Dial({
  value,
  onChange,
  onCommit,
  focusKey = null,
  label,
  strings,
}: {
  value: number;
  onChange: (n: number) => void;
  /** Enter on the slider locks the number in, like the button below it. */
  onCommit: () => void;
  /** When this changes and focus was lost (the busy Guess button), the slider takes it back. */
  focusKey?: number | null;
  label?: string;
  strings: NumberDuelStrings;
}) {
  const set = (n: number) => onChange(clampNumber(n));
  const dialRef = useRef<HTMLDivElement>(null);
  useReclaimFocus(dialRef, true, focusKey, 'input[type="range"]');
  return (
    <div ref={dialRef}>
      {label ? <p className={cn('mb-2 text-center', EYEBROW)}>{label}</p> : null}
      <div className="flex items-center justify-center gap-3">
        <button
          tabIndex={0}
          type="button"
          onClick={() => set(value - 1)}
          className={DIAL_STEP}
          aria-label={strings.stepDown}
        >
          <MinusIcon aria-hidden="true" className="h-4 w-4" />
        </button>
        <span className="min-w-[3ch] rounded-[1.25rem] border border-indigo-300/35 bg-indigo-50/85 px-4 py-2 text-center font-mono text-5xl font-black tabular-nums text-indigo-700 shadow-sm dark:border-indigo-300/20 dark:bg-indigo-300/10 dark:text-indigo-100">
          {value}
        </span>
        <button
          tabIndex={0}
          type="button"
          onClick={() => set(value + 1)}
          className={DIAL_STEP}
          aria-label={strings.stepUp}
        >
          <PlusIcon aria-hidden="true" className="h-4 w-4" />
        </button>
      </div>
      <input
        type="range"
        min={MIN_NUMBER}
        max={MAX_NUMBER}
        value={value}
        onChange={(e) => set(Number(e.target.value))}
        onKeyDown={(e) => {
          if (e.key !== 'Enter') return;
          e.preventDefault();
          onCommit();
        }}
        className="game-range mt-3 w-full accent-indigo-600"
        aria-label={label ?? strings.numberLabel}
      />
    </div>
  );
}

export function GuessLog({
  attempts,
  strings,
}: {
  attempts: Attempt[];
  strings: NumberDuelStrings;
}) {
  if (attempts.length === 0) return null;
  return (
    <div className="flex flex-col gap-1.5">
      <span className={cn('text-center', EYEBROW)}>{strings.guessCount(attempts.length)}</span>
      <ol
        role="list"
        aria-label={strings.guessFeed}
        className="flex gap-1.5 overflow-x-auto pb-0.5 [-ms-overflow-style:none] [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
      >
        {attempts.map((a, i) => {
          const heatRing = a.result === 'correct' ? MATCH_TONE : HEAT_STYLE[a.heat].ring;
          return (
            <li
              key={i}
              className={cn(
                'inline-flex shrink-0 items-center gap-1 rounded-full border px-2.5 py-1 font-mono text-xs font-black shadow-sm',
                heatRing,
              )}
            >
              {a.value}
              {a.result === 'higher' && (
                <ArrowUpIcon role="img" aria-label={strings.higher} className="h-3 w-3" />
              )}
              {a.result === 'lower' && (
                <ArrowDownIcon role="img" aria-label={strings.lower} className="h-3 w-3" />
              )}
              {a.result === 'correct' && '✓'}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

export function WaitState({ text }: { text: string }) {
  return (
    <div
      role="status"
      className={cn(
        'flex flex-col items-center gap-2 rounded-[1.5rem] border py-8 text-center text-ink3 shadow-sm backdrop-blur',
        TILE,
      )}
    >
      <Loader2Icon
        aria-hidden="true"
        className={cn('h-5 w-5 animate-spin motion-reduce:animate-none', BRAND_INK)}
      />
      <p className="max-w-xs text-xs font-semibold">{text}</p>
    </div>
  );
}

export function RoundRecap({
  justGuessed,
  count,
  peerName,
  strings,
}: {
  justGuessed: boolean;
  count?: number;
  peerName: string;
  strings: NumberDuelStrings;
}) {
  return (
    <div
      role="status"
      className={cn('rounded-[1.5rem] border px-4 py-4 text-center shadow-sm', BRAND_TILE)}
    >
      <p className={cn('text-base font-black', BRAND_INK)}>
        {justGuessed ? strings.crackedIt(count ?? 0) : strings.peerNeeded(peerName, count ?? 0)}
      </p>
      <p className="mt-1 text-xs font-semibold text-ink2">{strings.swappingRoles}</p>
    </div>
  );
}

export function SpectatorSeat({
  name,
  sub,
  accent,
}: {
  name: string;
  sub: string;
  accent?: boolean;
}) {
  return (
    <div
      className={cn(
        'flex min-w-0 flex-col items-center gap-1 rounded-[1.25rem] border px-2 py-2 text-center shadow-sm',
        accent
          ? 'border-indigo-300/45 bg-indigo-50/85 dark:border-indigo-300/20 dark:bg-indigo-300/10'
          : TILE,
      )}
    >
      <Avatar seed={name} name={name} size={28} />
      <span
        className={cn(
          'max-w-full truncate text-xs font-black',
          accent ? 'text-indigo-700 dark:text-indigo-100' : 'text-ink',
        )}
      >
        {name}
      </span>
      <span className="text-[length:var(--fs-2xs)] font-medium text-ink3">{sub}</span>
    </div>
  );
}
