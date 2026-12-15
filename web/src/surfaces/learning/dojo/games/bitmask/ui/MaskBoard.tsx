import { memo } from 'react';
import { cn } from '@/lib/utils/cn';
import { countLabel } from '@/lib/utils/plural';
import {
  itemsIn,
  maskBits,
  popcount,
  type MaskLevel,
  type MaskOp,
  type MaskState,
} from '../engine/mask';
import { useMaskBoard } from '../MaskGameProvider';

/** The marquee line for the op in progress, said in terms of the register. */
function opText(level: MaskLevel, op: MaskOp, state: MaskState): string {
  if (op.kind === 'build') {
    const left = popcount(op.want & ~state.mask);
    const names = itemsIn(level, op.want).join(', ');
    return `target ${op.want} = {${names}} · ${countLabel(left, 'dial')} left to OR in`;
  }
  if (op.kind === 'test') {
    const name = level.items[op.bit] ?? `item ${op.bit}`;
    // The dial is labelled 1-based and the shift is 0-based, so say both.
    return `is ${name} in ${op.mask}? · dial ${op.bit + 1} is bit ${op.bit}: (${op.mask} >> ${op.bit}) & 1 · ↵ yes, - no`;
  }
  if (op.kind === 'popcount') {
    return `how many items does ${op.mask} hold? · type the count`;
  }
  return state.mask === 0
    ? `submasks of ${op.mask} · the walk reached 0 — settle it with ↵`
    : `submasks of ${op.mask} · ${countLabel(state.trail.length, 'stop')} so far, press n`;
}

export const MaskBoard = memo(function MaskBoard() {
  const { level, state, op, complete } = useMaskBoard();
  const bits = maskBits(state.mask, level.n);
  const probed = op && op.kind === 'test' ? op.bit : -1;
  const wanted = op && op.kind === 'build' ? op.want : 0;

  return (
    <div className="mask-board">
      <p className="mask-board__op">
        {complete || !op ? (
          'vault open'
        ) : (
          <>
            <span className="mask-board__op-kind">{op.kind}</span> {opText(level, op, state)}
          </>
        )}
      </p>
      <div data-dojo-shake className="mask-board__vault" role="group" aria-label="Vault dials">
        <div className="mask-board__dials">
          {bits.map((lit, index) => (
            <div key={index} className="mask-board__dial">
              <span className="mask-board__dial-key">{index + 1}</span>
              <div
                className={cn(
                  'mask-board__lamp',
                  lit && 'mask-board__lamp--lit',
                  index === probed && 'mask-board__lamp--probed',
                  !lit && ((wanted >> index) & 1) === 1 && 'mask-board__lamp--wanted',
                )}
                aria-label={`dial ${index + 1}, ${level.items[index] ?? ''}: ${lit ? 'in the set' : 'out'}`}
              />
              <span className="mask-board__item">{level.items[index] ?? '·'}</span>
            </div>
          ))}
        </div>
        <p className="mask-board__readout">
          register <span className="mask-board__readout-value">{state.mask}</span>
          <span className="mask-board__readout-set">
            {' '}
            = &#123;{itemsIn(level, state.mask).join(', ')}&#125;
          </span>
        </p>
        {state.trail.length ? (
          <div className="mask-board__trail" aria-label="Submasks visited">
            {state.trail.map((sub, index) => (
              <span
                // The walk never repeats a submask, so the value is its identity.
                key={sub}
                className={cn(
                  'mask-board__stop',
                  index === state.trail.length - 1 && 'mask-board__stop--now',
                )}
              >
                {sub}
              </span>
            ))}
          </div>
        ) : null}
      </div>
    </div>
  );
});
