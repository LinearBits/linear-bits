import { CircleIcon, XIcon } from 'lucide-react';
import { focusRing } from '@linearbits/sdk/ui';
import { Avatar } from '../../../design/components/Avatar';
import { cn } from '@linearbits/shared/ui/cn';
import { BRAND_INK, FROST_CARD, TAP_MOTION } from '../shared/chrome';
import type { Mark } from './logic';

/**
 * SVG line drawn from the first to the last cell of the winning triple, with a
 * stroke-dash "draw-on" animation. Positions are cell-center percentages on the
 * 3×3 grid, so it overlays perfectly regardless of board pixel size.
 */
export function WinningStroke({
  line,
  reduced,
}: {
  line: readonly [number, number, number];
  reduced: boolean;
}) {
  const center = (idx: number) => {
    const col = idx % 3;
    const row = Math.floor(idx / 3);
    // Cell centers at 1/6, 3/6, 5/6 of each axis.
    return { x: ((col * 2 + 1) / 6) * 100, y: ((row * 2 + 1) / 6) * 100 };
  };
  const a = center(line[0]);
  const b = center(line[2]);
  return (
    <svg
      className="pointer-events-none absolute inset-0 z-20 h-full w-full overflow-visible rtl:-scale-x-100"
      viewBox="0 0 100 100"
      preserveAspectRatio="none"
      aria-hidden
    >
      <line
        x1={a.x}
        y1={a.y}
        x2={b.x}
        y2={b.y}
        stroke="#10b981"
        strokeWidth={2.4}
        strokeLinecap="round"
        vectorEffect="non-scaling-stroke"
        style={
          reduced
            ? undefined
            : {
                strokeDasharray: 200,
                strokeDashoffset: 200,
                animation: 'eg-ttt-strike 0.45s ease-out forwards',
              }
        }
      />
    </svg>
  );
}

export function Cell({
  mark,
  label,
  highlighted,
  justPlaced,
  disabled,
  reduced,
  onClick,
}: {
  mark: Mark | null;
  label: string;
  highlighted: boolean;
  justPlaced: boolean;
  disabled: boolean;
  reduced: boolean;
  onClick: () => void;
}) {
  // Freshly placed marks pop in; existing ones render statically (no re-animate).
  const animate = mark && justPlaced && !reduced;
  return (
    <button
      tabIndex={disabled ? -1 : 0}
      type="button"
      disabled={disabled}
      onClick={onClick}
      aria-label={label}
      className={cn(
        focusRing,
        TAP_MOTION,
        'flex aspect-square touch-manipulation items-center justify-center rounded-[1.1rem] border shadow-sm backdrop-blur disabled:pointer-events-none',
        highlighted
          ? 'border-emerald-300/55 bg-emerald-100/85 shadow-[0_14px_34px_rgba(5,150,105,0.16)] dark:border-emerald-300/20 dark:bg-emerald-300/10'
          : mark
            ? 'border-edge bg-panel/75'
            : 'border-edge bg-panel/55 hover:border-[var(--eg-brand-line)] hover:bg-panel2',
      )}
    >
      <span
        className="flex h-2/3 w-2/3 items-center justify-center"
        style={
          animate ? { animation: 'eg-ttt-pop 0.22s cubic-bezier(0.34,1.56,0.64,1)' } : undefined
        }
      >
        {mark === 'X' && (
          <XIcon className="h-full w-full text-cyan-700 dark:text-cyan-200" strokeWidth={2.7} />
        )}
        {mark === 'O' && (
          <CircleIcon
            className="h-[90%] w-[90%] text-slate-800 dark:text-slate-100"
            strokeWidth={2.7}
          />
        )}
      </span>
    </button>
  );
}

export function Scoreboard({
  me,
  peer,
  myMark,
  myScore,
  peerScore,
  draws,
  drawsLabel,
  isSpectator,
}: {
  me: string;
  peer: string;
  myMark: Mark;
  myScore: number;
  peerScore: number;
  draws: number;
  drawsLabel: string;
  isSpectator: boolean;
}) {
  const peerMark: Mark = myMark === 'X' ? 'O' : 'X';
  return (
    <div
      className={cn(
        'flex items-stretch justify-center gap-2 rounded-[1.5rem] p-3 text-center',
        FROST_CARD,
      )}
    >
      <Tally name={me} mark={myMark} score={myScore} accent={!isSpectator} />
      <div className="flex flex-col items-center justify-center px-1">
        <div className="font-mono text-[length:var(--fs-2xs)] font-black uppercase tracking-wide text-ink3">
          {drawsLabel}
        </div>
        <div className="font-mono text-lg font-black tabular-nums text-ink2">{draws}</div>
      </div>
      <Tally name={peer} mark={peerMark} score={peerScore} />
    </div>
  );
}

function Tally({
  name,
  mark,
  score,
  accent,
}: {
  name: string;
  mark: Mark;
  score: number;
  accent?: boolean;
}) {
  return (
    <div className="min-w-0 flex-1">
      <div className="flex items-center justify-center gap-1.5">
        <Avatar seed={name} name={name} size={20} />
        <div className="min-w-0 truncate text-xs font-bold text-ink">
          {name} <span className="text-ink3">({mark})</span>
        </div>
      </div>
      <div
        className={cn(
          'font-mono text-xl font-black tabular-nums',
          accent ? BRAND_INK : 'text-ink2',
        )}
      >
        {score}
      </div>
    </div>
  );
}
