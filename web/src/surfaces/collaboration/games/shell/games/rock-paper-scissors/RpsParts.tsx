import { useEffect, useId, useRef } from 'react';
import { focusRing } from '@linearbits/sdk/ui';
import { Avatar } from '../../../design/components/Avatar';
import { cn } from '@linearbits/shared/ui/cn';
import { BRAND_INK, BRAND_TILE, EYEBROW, FROST_CARD, TAP_MOTION, TILE } from '../shared/chrome';
import { VsChip } from '../shared/GameChrome';

/** Compact per-player score row with avatars — scales from 2 up to capacity. */
export function Scoreboard({
  roster,
  scores,
  selfId,
  taunts,
  versusLabel,
}: {
  roster: { id: string; name: string }[];
  scores: Record<string, number>;
  selfId?: string;
  taunts: Record<string, string>;
  versusLabel: string;
}) {
  if (roster.length <= 2) {
    const [a, b] = roster;
    const aId = a?.id;
    const bId = b?.id;
    return (
      <div
        className={cn(
          'flex items-center justify-center gap-3 rounded-[1.5rem] p-3 text-center',
          FROST_CARD,
        )}
      >
        <PlayerScore
          {...(a !== undefined ? { player: a } : {})}
          score={aId ? (scores[aId] ?? 0) : 0}
          isSelf={aId === selfId}
        />
        <VsChip label={versusLabel} />
        <PlayerScore
          {...(b !== undefined ? { player: b } : {})}
          score={bId ? (scores[bId] ?? 0) : 0}
          isSelf={bId === selfId}
          align="end"
          muted
        />
      </div>
    );
  }
  return (
    <div className="flex flex-wrap items-center justify-center gap-2">
      {roster.map((p) => (
        <div
          key={p.id}
          className={cn(
            'flex items-center gap-1.5 rounded-full border px-2.5 py-1 shadow-sm backdrop-blur',
            p.id === selfId ? BRAND_TILE : TILE,
          )}
        >
          <Avatar seed={p.id} name={p.name} size={20} />
          <span className="max-w-20 truncate text-xs font-bold text-ink2">{p.name}</span>
          <span className={cn('font-mono text-sm font-black tabular-nums', BRAND_INK)}>
            {scores[p.id] ?? 0}
          </span>
          {taunts[p.id] ? <span className="text-sm leading-none">{taunts[p.id]}</span> : null}
        </div>
      ))}
    </div>
  );
}

function PlayerScore({
  player,
  score,
  isSelf,
  align,
  muted,
}: {
  player?: { id: string; name: string };
  score: number;
  isSelf?: boolean;
  align?: 'start' | 'end';
  muted?: boolean;
}) {
  return (
    <div className={cn('min-w-0 flex-1', align === 'end' && 'text-end')}>
      <div className={cn('flex items-center gap-1.5', align === 'end' && 'justify-end')}>
        {player ? (
          <Avatar
            seed={player.id}
            name={player.name}
            size={22}
            {...(isSelf ? { ring: '#0891b2' } : {})}
          />
        ) : null}
        <span className="min-w-0 truncate text-sm font-bold text-ink">{player?.name ?? '—'}</span>
      </div>
      <div
        className={cn('font-mono text-xl font-black tabular-nums', muted ? 'text-ink2' : BRAND_INK)}
      >
        {score}
      </div>
    </div>
  );
}

export function Hand({
  label,
  emoji,
  locked,
  revealed,
  taunt,
  reduced,
}: {
  label: string;
  emoji: string;
  locked: boolean;
  revealed: boolean;
  taunt?: string;
  reduced: boolean;
}) {
  const emojiRef = useRef<HTMLSpanElement>(null);

  // Pop the hand when it flips to its revealed face (WAAPI, no global CSS).
  useEffect(() => {
    if (!revealed || reduced) return;
    emojiRef.current?.animate(
      [
        { transform: 'scale(0.6) rotate(-12deg)', opacity: 0.4 },
        { transform: 'scale(1.15) rotate(4deg)', opacity: 1, offset: 0.6 },
        { transform: 'scale(1) rotate(0deg)', opacity: 1 },
      ],
      { duration: 320, easing: 'cubic-bezier(0.2,0.7,0.2,1)' },
    );
  }, [revealed, emoji, reduced]);

  return (
    <div
      className={cn(
        'relative flex min-w-0 flex-col items-center gap-2 rounded-[1.35rem] border p-3 shadow-sm backdrop-blur transition motion-reduce:transition-none',
        revealed
          ? 'border-amber-300/45 bg-amber-50/85 shadow-[0_14px_34px_rgba(245,158,11,0.14)] dark:border-amber-300/20 dark:bg-amber-300/10'
          : locked
            ? TILE
            : 'border-edge bg-panel/50',
      )}
    >
      {taunt ? (
        <span
          className={cn(
            'absolute -top-2 end-1 text-2xl leading-none',
            !reduced && 'animate-bounce',
          )}
          aria-hidden
        >
          {taunt}
        </span>
      ) : null}
      <span ref={emojiRef} className="text-4xl leading-none drop-shadow-sm">
        {emoji}
      </span>
      <span className="max-w-full truncate text-xs font-black text-ink2">{label}</span>
    </div>
  );
}

/** Row of one-tap taunt emojis flung during the reveal beat. */
export function TauntBar({
  taunts,
  onFling,
  label,
}: {
  taunts: string[];
  onFling: (e: string) => void;
  label: string;
}) {
  const labelId = useId();
  return (
    <div className="flex flex-col items-center gap-1.5">
      <span id={labelId} className={EYEBROW}>
        {label}
      </span>
      <div role="group" aria-labelledby={labelId} className="flex flex-wrap justify-center gap-1.5">
        {taunts.map((e) => (
          <button
            tabIndex={0}
            key={e}
            type="button"
            onClick={() => onFling(e)}
            className={cn(
              focusRing,
              TAP_MOTION,
              TILE,
              'grid h-9 w-9 touch-manipulation place-items-center rounded-full border text-lg shadow-sm hover:bg-panel2 active:scale-90',
            )}
          >
            {e}
          </button>
        ))}
      </div>
    </div>
  );
}
