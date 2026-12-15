import { memo } from 'react';
import { cn } from '@/lib/utils/cn';
import { countLabel } from '@/lib/utils/plural';
import { lampBits, type BitOp, type BitsState } from '../engine/bits';
import { useBitsBoard } from '../BitsGameProvider';

/** The marquee line for the op in progress, in terms of what the lamps show. */
function opText(op: BitOp, state: BitsState): string {
  if (op.kind === 'count') {
    return `${op.n} · ${countLabel(state.cleared, 'strike')} so far`;
  }
  if (op.kind === 'power') {
    return `${op.n} · ${state.probed ? 'probed — settle with ↵ or -' : 'one & probe, then the verdict'}`;
  }
  if (op.kind === 'single') {
    const left = op.values.length - state.folded;
    return left > 0
      ? `${countLabel(left, 'value')} left · pairs cancel`
      : 'stream spent · name the survivor';
  }
  if (state.masked) return `bit ${op.bit} of ${op.n} · masked — read lamp 0`;
  return `bit ${op.bit} of ${op.n} · ${countLabel(op.bit - state.shifted, 'shift')} left, then &`;
}

export const BitsBoard = memo(function BitsBoard() {
  const { level, state, op, complete } = useBitsBoard();
  const bits = lampBits(state.register, level.width);

  return (
    <div className="bits-board">
      <p className="bits-board__op">
        {complete || !op ? (
          'forge settled'
        ) : (
          <>
            <span className="bits-board__op-kind">{op.kind}</span> {opText(op, state)}
          </>
        )}
      </p>
      <div data-dojo-shake className="bits-board__forge" role="group" aria-label="Bit lamps">
        <div className="bits-board__lamps">
          {bits.map((lit, i) => {
            const index = level.width - 1 - i;
            return (
              <div key={index} className="bits-board__cell">
                <div
                  className={cn('bits-board__lamp', lit && 'bits-board__lamp--lit')}
                  aria-label={`lamp ${index}: ${lit ? 'lit' : 'dark'}`}
                />
                <span className="bits-board__lamp-index">{index}</span>
              </div>
            );
          })}
        </div>
        <p className="bits-board__readout">
          decimal <span className="bits-board__readout-value">{state.register}</span>
        </p>
        {op?.kind === 'single' ? (
          <div className="bits-board__stream" aria-label="Value stream">
            {op.values.map((value, i) => (
              <span
                // The stream is fixed for the level, so position is identity.
                key={`${i}:${value}`}
                className={cn(
                  'bits-board__chip',
                  i < state.folded && 'bits-board__chip--spent',
                  i === state.folded && 'bits-board__chip--next',
                )}
              >
                {value}
              </span>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
});
