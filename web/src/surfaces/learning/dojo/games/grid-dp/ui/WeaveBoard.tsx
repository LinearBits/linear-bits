import { Fragment, memo, useMemo } from 'react';
import { cn } from '@/lib/utils/cn';
import { usesZero, type WeaveLevel, type WeaveMode } from '../engine/weave';
import { DojoCellActionTab } from '@/surfaces/learning/dojo/ui/DojoCellActionTab';
import { useWeaveBoard } from '../WeaveGameProvider';

const MODE_RECURRENCE: Record<WeaveMode, string> = {
  paths: 'square = up + left',
  lcs: 'letters match → up-left + 1 · letters differ → the larger of up and left',
  edit: 'letters match → up-left · letters differ → 1 + the smallest of the three',
  square: 'filled tile → 1 + the smallest of the three · empty tile = 0',
  minpath: 'square = its own cost + the cheaper of up and left',
};

/**
 * The recurrence this floor runs, printed over the loom so it is never a secret.
 * A counting floor only mentions blocked squares when it actually has one.
 */
export function recurrenceFor(level: WeaveLevel): string {
  if (level.mode === 'paths' && usesZero(level)) {
    return 'open square = up + left · blocked square = 0';
  }
  return MODE_RECURRENCE[level.mode];
}

const MODE_LABEL: Record<WeaveMode, string> = {
  paths: 'routes',
  lcs: 'shared run',
  edit: 'edits',
  square: 'solid block',
  minpath: 'cheapest run',
};

/** The base row and column are labelled by what they mean, not by an index. */
function zeroLabel(mode: WeaveMode): string {
  return mode === 'lcs' || mode === 'edit' ? '∅' : '0';
}

/** The square's own datum — openness, tile or cost — for the modes that have one. */
function datumOf(level: WeaveLevel, row: number, col: number): number | null {
  if (level.mode === 'lcs' || level.mode === 'edit') return null;
  return level.grid?.[row]?.[col] ?? null;
}

export const WeaveBoard = memo(function WeaveBoard() {
  const { level, state, rule, complete, handleKey } = useWeaveBoard();
  const cursor = rule?.cell ?? null;
  const sources = useMemo(
    () =>
      new Set(
        (rule?.sources ?? []).map((source) => {
          const row = source === 'left' ? rule!.cell.row : rule!.cell.row - 1;
          const col = source === 'up' ? rule!.cell.col : rule!.cell.col - 1;
          return `${row},${col}`;
        }),
      ),
    [rule],
  );
  const label = zeroLabel(level.mode);
  const blockable = level.mode === 'paths' || level.mode === 'square';

  return (
    <div className="weave-board" role="group" aria-label="Weaving floor">
      <p className="weave-board__rule">
        <span className="weave-board__rule-mode">{MODE_LABEL[level.mode]}</span>{' '}
        {recurrenceFor(level)}
      </p>
      <div data-dojo-shake className="weave-board__sheet">
        <div
          className="weave-board__grid"
          style={{
            gridTemplateColumns: `var(--weave-head) repeat(${level.cols + 1}, var(--weave-cell))`,
          }}
        >
          <span className="weave-board__corner" aria-hidden />
          {Array.from({ length: level.cols + 1 }, (_, col) => (
            <span key={`top-${col}`} className="weave-board__head weave-board__head--top">
              {col === 0 ? label : level.top[col - 1]}
            </span>
          ))}
          {Array.from({ length: level.rows + 1 }, (_, row) => (
            <Fragment key={`row-${row}`}>
              <span className="weave-board__head weave-board__head--side">
                {row === 0 ? label : level.left[row - 1]}
              </span>
              {Array.from({ length: level.cols + 1 }, (_, col) => {
                const value = state.table[row]?.[col] ?? null;
                const datum = datumOf(level, row, col);
                const base = row === 0 || col === 0;
                const isCursor = cursor?.row === row && cursor.col === col;
                return (
                  <span
                    key={`cell-${row}-${col}`}
                    className={cn(
                      'weave-board__cell',
                      base && 'weave-board__cell--base',
                      value == null && 'weave-board__cell--blank',
                      blockable && datum === 0 && 'weave-board__cell--blocked',
                      sources.has(`${row},${col}`) && 'weave-board__cell--source',
                      isCursor && 'weave-board__cell--cursor',
                    )}
                    aria-label={`row ${row} column ${col}${base ? ', base case' : ''}${
                      datum == null
                        ? ''
                        : `, ${level.mode === 'minpath' ? 'cost' : 'tile'} ${datum}`
                    }, ${value == null ? 'not woven' : `holds ${value}`}${
                      isCursor ? ', the loom is here' : ''
                    }`}
                  >
                    {(() => {
                      if (!isCursor || complete || !rule) return null;
                      const targetKey = rule.keys[0];
                      if (!targetKey) return null;
                      return (
                        <DojoCellActionTab
                          action={
                            targetKey === 'd'
                              ? 'Diagonal match'
                              : targetKey === 'z'
                                ? 'Zero square'
                                : targetKey === 'u'
                                  ? 'Step from up'
                                  : targetKey === 'l'
                                    ? 'Step from left'
                                    : 'Combine neighbours'
                          }
                          actionKey={targetKey}
                          icon="⚡"
                          onClick={() => handleKey(targetKey)}
                          variant="matrix"
                        />
                      );
                    })()}
                    {datum == null ? null : <span className="weave-board__datum">{datum}</span>}
                    <span className="weave-board__figure">{value == null ? '·' : value}</span>
                  </span>
                );
              })}
            </Fragment>
          ))}
        </div>
      </div>
      <p className="weave-board__now">
        {complete || !rule ? (
          'tapestry finished — every square read only what was already behind it'
        ) : (
          <>
            <span className="weave-board__now-cell">
              row {rule.cell.row} · column {rule.cell.col}
            </span>{' '}
            up-left {state.table[rule.cell.row - 1]?.[rule.cell.col - 1]} · up{' '}
            {state.table[rule.cell.row - 1]?.[rule.cell.col]} · left{' '}
            {state.table[rule.cell.row]?.[rule.cell.col - 1]}
          </>
        )}
      </p>
    </div>
  );
});
