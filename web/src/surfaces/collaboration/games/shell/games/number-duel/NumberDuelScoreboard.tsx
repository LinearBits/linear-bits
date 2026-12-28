import { cn } from '@linearbits/shared/ui/cn';
import { BRAND_INK, BRAND_TILE, FROST_CARD } from '../shared/chrome';
import { VsChip } from '../shared/GameChrome';

/** Head-to-head guess counts — filled after each round completes. */
export function Scoreboard({
  meName,
  peerName,
  myCount,
  peerCount,
  myGuessing,
  peerGuessing,
  round,
  total,
  liveLabel,
  versusLabel,
}: {
  meName: string;
  peerName: string;
  myCount?: number;
  peerCount?: number;
  myGuessing?: boolean;
  peerGuessing?: boolean;
  round: number;
  total: number;
  liveLabel: string;
  versusLabel: string;
}) {
  return (
    <div
      className={cn(
        'flex items-center justify-center gap-3 rounded-[1.5rem] p-3 text-center',
        FROST_CARD,
      )}
    >
      <ScoreCell
        name={meName}
        {...(myCount !== undefined ? { count: myCount } : {})}
        {...(myGuessing ? { active: myGuessing } : {})}
        liveLabel={liveLabel}
      />
      <div className="flex flex-col items-center gap-0.5">
        <VsChip small label={versusLabel} />
        <span className="font-mono text-[length:var(--fs-2xs)] font-black tabular-nums text-ink3">
          {round}/{total}
        </span>
      </div>
      <ScoreCell
        name={peerName}
        {...(peerCount !== undefined ? { count: peerCount } : {})}
        {...(peerGuessing ? { active: peerGuessing } : {})}
        liveLabel={liveLabel}
        muted
      />
    </div>
  );
}

function ScoreCell({
  name,
  count,
  active,
  liveLabel,
  muted,
}: {
  name: string;
  count?: number;
  active?: boolean;
  liveLabel: string;
  muted?: boolean;
}) {
  return (
    <div className="min-w-0 flex-1">
      <div className="truncate text-xs font-bold text-ink2">{name}</div>
      <div
        className={cn(
          'font-mono text-2xl font-black tabular-nums',
          muted ? 'text-ink3' : BRAND_INK,
        )}
      >
        {count ?? '—'}
      </div>
      {active ? (
        <span
          className={cn(
            'rounded-full border px-2 py-0.5 text-[length:var(--fs-2xs)] font-black uppercase tracking-wide',
            BRAND_TILE,
            BRAND_INK,
          )}
        >
          {liveLabel}
        </span>
      ) : null}
    </div>
  );
}
