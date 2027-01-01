import { cn } from '@linearbits/shared/ui/cn';
import { FLAG_STATE_CHIP, flagStatusLabel, type FlagRow } from './flagRows';

const chip = 'rounded-full border px-1.5 py-0.5 text-[12px] font-semibold uppercase tracking-wide';

/** Effective state, plus Override and Staged when they apply — the card and the table share it. */
export function FlagStateChips({ row }: { row: FlagRow }) {
  return (
    <div className="flex flex-wrap gap-1">
      <span className={cn(chip, FLAG_STATE_CHIP[row.state])}>{flagStatusLabel(row)}</span>
      {row.overridden ? (
        <span className={cn(chip, 'border-edge bg-panel text-ink3')}>Override</span>
      ) : null}
      {row.staged ? (
        <span
          className={cn(
            chip,
            'border-[color:color-mix(in_srgb,var(--warn)_40%,transparent)] bg-[color:color-mix(in_srgb,var(--warn)_10%,transparent)] text-warn',
          )}
        >
          Staged
        </span>
      ) : null}
    </div>
  );
}
