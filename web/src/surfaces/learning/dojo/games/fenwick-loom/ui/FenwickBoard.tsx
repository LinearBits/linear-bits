import { useFenwickGame } from '../FenwickLoomGameProvider';
import { lsb } from '../engine/fenwick';

export function FenwickBoard() {
  const { level, state } = useFenwickGame();
  const { tree, cursor, opIndex, currentAcc } = state;
  const fallbackOp = level.ops[0]!;
  const op = level.ops[opIndex] ?? level.ops[level.ops.length - 1] ?? fallbackOp;

  return (
    <div className="fenwick-board" role="region" aria-label="Fenwick Loom board">
      <div className="fenwick-board__hud">
        <div className="fenwick-board__pill fenwick-board__pill--op">
          <span>Operation:</span>
          <strong>
            {op.type === 'query'
              ? `Prefix Query [1..${op.index}] (Sum: ${currentAcc})`
              : `Point Update [${op.index}] with ${op.delta >= 0 ? `+${op.delta}` : op.delta}`}
          </strong>
        </div>
        {cursor > 0 && (
          <div className="fenwick-board__pill fenwick-board__pill--bit">
            <span>
              LSB({cursor}) = {lsb(cursor)}:
            </span>
            <strong>
              {op.type === 'query'
                ? `${cursor} - ${lsb(cursor)} → ${cursor - lsb(cursor)}`
                : `${cursor} + ${lsb(cursor)} → ${cursor + lsb(cursor)}`}
            </strong>
          </div>
        )}
      </div>

      <div className="fenwick-board__grid">
        {Array.from({ length: level.size }, (_, idx) => {
          const bitIndex = idx + 1;
          const isCursor = cursor === bitIndex;
          const val = tree[bitIndex] ?? 0;
          const bin = bitIndex.toString(2).padStart(4, '0');

          return (
            <div
              key={bitIndex}
              className={`fenwick-board__slot ${isCursor ? 'fenwick-board__slot--cursor' : ''}`}
            >
              {isCursor && <span className="fenwick-board__badge">LSB HOP</span>}
              <span className="fenwick-board__val">{val}</span>
              <span className="fenwick-board__idx">T[{bitIndex}]</span>
              <span className="fenwick-board__binary">{bin}</span>
            </div>
          );
        })}
      </div>
    </div>
  );
}
