import { memo } from 'react';
import { cn } from '@/lib/utils/cn';
import { columnsOf, digitsOf, type DigitOp, type DigitsState } from '../engine/digits';
import { useDigitsBoard } from '../DigitsGameProvider';

/** Digits of n, most significant first, padded with blanks to `cols` tiles. */
function paddedDigits(n: number, cols: number): (number | null)[] {
  const digits = digitsOf(n);
  return [...Array.from({ length: cols - digits.length }, () => null), ...digits];
}

function Tile({ digit, active, out }: { digit: number | null; active?: boolean; out?: boolean }) {
  return (
    <span
      className={cn(
        'digits-board__tile',
        digit === null && 'digits-board__tile--ghost',
        active && 'digits-board__tile--active',
        out && 'digits-board__tile--out',
      )}
    >
      {digit ?? ''}
    </span>
  );
}

/** Reverse and sum share the board: one number ground down, one output row. */
function PeelMill({
  op,
  state,
}: {
  op: Extract<DigitOp, { kind: 'reverse' | 'sum' }>;
  state: DigitsState;
}) {
  const digits = digitsOf(state.remaining);
  return (
    <>
      <div className="digits-board__row" aria-label="Remaining number">
        <span className="digits-board__label">n</span>
        {digits.map((digit, index) => (
          <Tile key={index} digit={digit} active={index === digits.length - 1} />
        ))}
      </div>
      {op.kind === 'reverse' ? (
        <div className="digits-board__row" aria-label="Reversed output">
          <span className="digits-board__label">out</span>
          {state.claimed.length ? (
            state.claimed.map((digit, index) => <Tile key={index} digit={digit} out />)
          ) : (
            <span className="digits-board__empty">nothing milled yet</span>
          )}
        </div>
      ) : (
        <p className="digits-board__total" aria-label="Running total">
          total <span className="digits-board__total-value">{state.built}</span>
        </p>
      )}
    </>
  );
}

/** Column addition: the two numbers stacked, active column lit, carry lamp. */
function AddMill({ op, state }: { op: Extract<DigitOp, { kind: 'add' }>; state: DigitsState }) {
  const cols = columnsOf(op);
  // Tiles read left to right, but the mill walks right to left.
  const activeTile = state.column < cols ? cols - 1 - state.column : null;
  const carryStage = state.column >= cols && state.carry === 1;
  const output = [...state.claimed].reverse();
  return (
    <div className="digits-board__stack">
      <div className="digits-board__row" aria-label="First number">
        <span className="digits-board__label">a</span>
        {paddedDigits(op.a, cols).map((digit, index) => (
          <Tile key={index} digit={digit} active={index === activeTile} />
        ))}
      </div>
      <div className="digits-board__row" aria-label="Second number">
        <span className="digits-board__label digits-board__plus">+</span>
        {paddedDigits(op.b, cols).map((digit, index) => (
          <Tile key={index} digit={digit} active={index === activeTile} />
        ))}
      </div>
      <div className="digits-board__rule" role="presentation" />
      <div className="digits-board__row" aria-label="Carry lamp">
        <span className="digits-board__label">carry</span>
        <span
          className={cn(
            'digits-board__lamp',
            state.carry === 1 && 'digits-board__lamp--lit',
            carryStage && 'digits-board__lamp--active',
          )}
          aria-label={state.carry === 1 ? 'carry lit' : 'carry dark'}
        />
      </div>
      <div className="digits-board__row" aria-label="Result so far">
        <span className="digits-board__label">out</span>
        {output.length ? (
          output.map((digit, index) => <Tile key={index} digit={digit} out />)
        ) : (
          <span className="digits-board__empty">nothing milled yet</span>
        )}
      </div>
    </div>
  );
}

export const DigitsBoard = memo(function DigitsBoard() {
  const { state, op, complete } = useDigitsBoard();

  return (
    <div className="digits-board" role="group" aria-label="Digit mill">
      <p className="digits-board__op">
        {complete || !op ? (
          'mill settled'
        ) : (
          <>
            <span className="digits-board__op-kind">{op.kind}</span>{' '}
            {op.kind === 'add' ? `${op.a} + ${op.b}` : op.n}
          </>
        )}
      </p>
      <div data-dojo-shake className="digits-board__mill">
        {complete || !op ? (
          <div className="digits-board__row" aria-label="Settled values">
            {state.results.map((result, index) => (
              <span key={index} className="digits-board__tile digits-board__tile--out">
                {result.value}
              </span>
            ))}
          </div>
        ) : op.kind === 'add' ? (
          <AddMill op={op} state={state} />
        ) : (
          <PeelMill op={op} state={state} />
        )}
      </div>
    </div>
  );
});
