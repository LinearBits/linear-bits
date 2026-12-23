import { memo, useMemo } from 'react';
import { Tooltip } from '@linearbits/design/components';
import { cn } from '@/lib/utils/cn';
import { DojoKbd } from '@/surfaces/learning/dojo/ui/shared';
import { dojoColumnBudget, dojoGridChromePx } from '@/surfaces/learning/dojo/ui/dojoBoardSizing';
import { bestCandidates, candidatesAt } from '../engine/forge';
import { DojoCellActionTab } from '@/surfaces/learning/dojo/ui/DojoCellActionTab';
import { useForgeBoard } from '../ForgeGameProvider';

const FLASH_RING = 'inset 0 0 0 2px color-mix(in srgb, var(--accent) 75%, transparent)';

function cellText(value: number | null): string {
  if (value === null) return '·';
  if (!Number.isFinite(value)) return '∞';
  return String(value);
}

/** Shows what the current cell is asking: which pasts each coin points back to. */
export function ForgeBanner() {
  const { level, dp, cursor, complete, trace } = useForgeBoard();

  return (
    <div
      data-dojo-shake
      role="status"
      aria-live="polite"
      className={cn('forge-board__banner', complete && 'forge-board__banner--complete')}
    >
      {complete ? (
        <span>
          {trace
            ? `dp[${level.n}] = ${dp[level.n]} — optimal: ${[...trace.coins]
                .sort((a, b) => b - a)
                .join('¢ + ')}¢`
            : `dp[${level.n}] = ∞ — unreachable`}
        </span>
      ) : (
        <>
          <span className="text-[length:var(--fs-2xs)] font-bold uppercase tracking-wider text-[color:var(--dojo-accent-ink,var(--accent-text))]">
            FORGING DP[{cursor}]
          </span>
          {level.coins.map((coin) => {
            const cand = candidatesAt(dp, cursor, level.coins).find((c) => c.coin === coin);
            return (
              <span key={coin} className={cn(!cand && 'text-ink3 line-through')}>
                {coin}¢→1+dp[{cursor - coin >= 0 ? cursor - coin : '—'}]
              </span>
            );
          })}
        </>
      )}
    </div>
  );
}

export const ForgeBoard = memo(function ForgeBoard() {
  const { level, dp, cursor, complete, trace, flash, handleKey } = useForgeBoard();
  const cells = level.n + 1;
  const chromePx = dojoGridChromePx(cells, 4);
  const cellSize = dojoColumnBudget(cells, chromePx, 5.5);
  const traceSet = useMemo(() => new Set(trace?.cells ?? []), [trace]);

  return (
    <div className="forge-board">
      <div
        role="grid"
        aria-label={`DP table for coins {${level.coins.join(', ')}} up to ${level.n}¢`}
        className="forge-board__grid"
        style={{ gridTemplateColumns: `repeat(${cells}, ${cellSize})` }}
      >
        {dp.map((value, i) => {
          const isCursor = i === cursor;
          const onTrace = complete && traceSet.has(i);
          const isFlash = flash?.cell === i;

          return (
            <div key={i} className="forge-board__column">
              <span
                aria-hidden
                className={cn('forge-board__header', isCursor && 'forge-board__header--cursor')}
                style={{ fontSize: `calc(${cellSize} * 0.3)` }}
              >
                {i}
              </span>
              <div
                role="gridcell"
                aria-label={`dp[${i}] = ${value === null ? 'unfilled' : cellText(value)}${isCursor ? ', current cell' : ''}${onTrace ? ', on the coin path' : ''}`}
                className={cn(
                  'forge-board__cell',
                  value !== null && 'forge-board__cell--filled',
                  value !== null && !Number.isFinite(value) && 'text-bad',
                  isCursor && 'forge-board__cell--cursor',
                  onTrace && 'forge-board__cell--trace',
                )}
                style={{
                  height: `calc(${cellSize} * 1.15)`,
                  fontSize: `calc(${cellSize} * 0.44)`,
                }}
              >
                {(() => {
                  if (!isCursor || complete) return null;
                  const best = bestCandidates(dp, cursor, level.coins);
                  const actionKey = best.length > 0 ? String(best[0]!.coin) : 'x';
                  const actionLabel = best.length > 0 ? `Forge via ${best[0]!.coin}¢` : 'Stamp ∞';
                  return (
                    <DojoCellActionTab
                      action={actionLabel}
                      actionKey={actionKey}
                      icon="⚡"
                      onClick={() => handleKey(actionKey)}
                      variant="array"
                    />
                  );
                })()}
                {cellText(value)}
                {isFlash ? (
                  <span
                    key={flash.seq}
                    aria-hidden
                    className="pointer-events-none absolute inset-0 animate-pulse rounded-[var(--radius)]"
                    style={{ boxShadow: FLASH_RING }}
                  />
                ) : null}
              </div>
            </div>
          );
        })}
      </div>
      <div className="forge-board__coins" aria-label="Coins">
        {level.coins.map((coin) => (
          <Tooltip key={coin} label={`forge via the ${coin}¢ coin (reads dp[i − ${coin}])`}>
            <button
              tabIndex={complete ? -1 : 0}
              type="button"
              onClick={(event) => {
                // A focused coin would replay itself on the next Space or Enter.
                if (event.detail > 0) event.currentTarget.blur();
                handleKey(String(coin));
              }}
              disabled={complete}
              aria-label={`Forge via the ${coin}¢ coin (reads dp[i − ${coin}])`}
              className="forge-board__coin-btn"
            >
              <DojoKbd>{coin}</DojoKbd>
              {coin}¢
            </button>
          </Tooltip>
        ))}
      </div>
    </div>
  );
});
