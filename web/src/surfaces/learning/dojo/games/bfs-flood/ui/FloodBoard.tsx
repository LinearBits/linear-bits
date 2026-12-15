import { memo, useMemo } from 'react';
import { cn } from '@/lib/utils/cn';
import { dojoColumnShare } from '@/surfaces/learning/dojo/ui/dojoBoardSizing';
import { DojoCellActionTab } from '@/surfaces/learning/dojo/ui/DojoCellActionTab';
import { useFloodBoard } from '../FloodGameProvider';

function QueueRibbon() {
  const { state, complete } = useFloodBoard();

  return (
    <div className="flood-board__queue tabular-nums" aria-label="BFS queue, oldest first">
      <span className="flood-board__queue-label">
        <span className="inline-block h-1.5 w-1.5 rounded-full bg-accent animate-pulse" />
        FIFO Queue
      </span>
      {state.queue.length === 0 ? (
        <span className="text-[length:var(--fs-2xs)] text-ink3 font-mono">empty</span>
      ) : (
        state.queue.map((cell, i) => (
          <span
            key={`${cell.r}-${cell.c}`}
            className={cn(
              'flood-board__queue-chip',
              i === 0 && !complete && 'flood-board__queue-chip--head',
            )}
            title={`#${i + 1} — cell (${cell.r},${cell.c}) at distance ${state.dist[cell.r]![cell.c]}`}
          >
            <span className={cn('font-mono font-bold', i === 0 ? 'text-accent' : 'text-ink2')}>
              #{i + 1}
            </span>
            <span className="font-mono text-ink3 text-[length:var(--fs-2xs)]">
              d{state.dist[cell.r]![cell.c]}
            </span>
          </span>
        ))
      )}
      {state.queue.length > 0 ? (
        <span className="text-[length:var(--fs-2xs)] text-ink3 font-mono">← head (FIFO)</span>
      ) : null}
    </div>
  );
}

export const FloodBoard = memo(function FloodBoard() {
  const { parsed, state, maxDist, complete, handleKey } = useFloodBoard();
  const cellSize = dojoColumnShare(parsed.cols, 84, 5.25);

  const queuePos = useMemo(
    () => new Map(state.queue.map((cell, i) => [`${cell.r},${cell.c}`, i + 1])),
    [state.queue],
  );

  const cells = [];
  for (let r = 0; r < parsed.rows; r++) {
    for (let c = 0; c < parsed.cols; c++) {
      const wall = parsed.walls[r]![c]!;
      const d = state.dist[r]![c]!;
      const pos = queuePos.get(`${r},${c}`);
      const isStar = parsed.star?.r === r && parsed.star?.c === c;
      const isSource = parsed.sources.some((s) => s.r === r && s.c === c);
      const flooded = d >= 0 && pos == null;
      const isHead = pos === 1;

      const tintPct = d >= 0 ? 16 + Math.round((54 * d) / Math.max(1, maxDist)) : 0;
      const starFound = isStar && d >= 0;

      let label: string | null = null;
      if (wall) label = null;
      else if (starFound) label = `★${d}`;
      else if (pos != null) label = String(pos);
      else if (flooded) label = String(d);
      else if (isStar) label = '★';

      cells.push(
        <div
          key={`${r}-${c}`}
          role="gridcell"
          aria-label={
            wall
              ? `(${r},${c}) wall`
              : `(${r},${c})${isSource ? ' source' : ''}${isStar ? ' star' : ''}${
                  pos != null
                    ? `, frontier position ${pos}${isHead ? ' (head)' : ''}, distance ${d}`
                    : flooded
                      ? `, flooded, distance ${d}`
                      : ', dry'
                }`
          }
          className={cn(
            'flood-board__cell',
            wall && 'flood-board__cell--wall',
            !wall && d < 0 && 'flood-board__cell--dry',
            !wall && pos != null && !starFound && 'flood-board__cell--frontier',
            isHead && !complete && 'flood-board__cell--head',
            !wall && flooded && !starFound && 'flood-board__cell--flooded',
            starFound && 'flood-board__cell--star-found',
          )}
          style={{
            height: cellSize,
            fontSize: `calc(${cellSize} * ${starFound ? 0.34 : 0.38})`,
            background: wall
              ? undefined
              : flooded && !starFound
                ? `color-mix(in srgb, var(--accent) ${tintPct}%, var(--panel))`
                : undefined,
          }}
        >
          {isHead && !complete && (
            <DojoCellActionTab
              action="Expand frontier"
              actionKey=" "
              icon="⚡"
              onClick={() => handleKey(' ')}
              variant="matrix"
            />
          )}
          {label}
        </div>,
      );
    }
  }

  return (
    <div className="flood-board">
      <QueueRibbon />
      <div
        data-dojo-shake
        role="grid"
        aria-label={`Flood grid, ${parsed.rows} rows by ${parsed.cols} columns`}
        className={cn('flood-board__grid', complete && 'vim-maze-board--complete')}
        style={{ gridTemplateColumns: `repeat(${parsed.cols}, ${cellSize})` }}
      >
        {cells}
      </div>
    </div>
  );
});
