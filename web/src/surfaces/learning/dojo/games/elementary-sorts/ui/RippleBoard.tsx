import { memo } from 'react';
import { cn } from '@/lib/utils/cn';
import { dojoColumnShare } from '@/surfaces/learning/dojo/ui/dojoBoardSizing';
import { countLabel } from '@/lib/utils/plural';
import { MODE_NAME, isSealed } from '../engine/ripple';
import { useRippleBoard } from '../ElementarySortsGameProvider';

export const RippleBoard = memo(function RippleBoard() {
  const { level, state, mode, inversions, complete } = useRippleBoard();
  const n = state.values.length;
  const width = dojoColumnShare(Math.max(n, 4), 60, 3.2);

  const passOver = mode === 'bubble' && state.cursor >= state.boundary - 1;
  const scanOver = mode === 'selection' && state.cursor >= n;

  const ask = complete
    ? 'the strip is sealed'
    : mode === 'bubble'
      ? passOver
        ? state.passSwaps === 0
          ? 'zero swaps this pass — seal the whole strip (p)'
          : `pass over — seal ${state.values[state.boundary - 1]} as final (p)`
        : `${state.values[state.cursor]} ? ${state.values[state.cursor + 1]} — in order (n) or inverted (s)?`
      : mode === 'insertion'
        ? state.key === null
          ? `take the next key, ${state.values[state.boundary]} (t)`
          : state.key === 0
            ? `key ${state.values[0]} is at the edge — place it (p)`
            : `${state.values[state.key - 1]} ? key ${state.values[state.key]} — larger (s) or not (p)?`
        : scanOver
          ? `scan over — place the minimum ${state.values[state.min]} (p)`
          : `min ${state.values[state.min]} ? ${state.values[state.cursor]} — below it (m) or not (n)?`;

  return (
    <div
      data-dojo-shake
      className="ripple-board"
      role="group"
      aria-label={`One strip of tiles being sorted by ${MODE_NAME[mode]}`}
    >
      <p className="ripple-board__head">
        <span className="ripple-board__mode">{MODE_NAME[mode]}</span>
        <span className="ripple-board__ask">{ask}</span>
      </p>

      <div className="ripple-board__strip" role="list" aria-label="The strip">
        {state.values.map((value, index) => {
          const sealed = isSealed(level, state, index);
          // Bubble's suffix and selection's prefix really are final; insertion's
          // prefix is only sorted, and a later key still shifts it right.
          const sealedWord = mode === 'insertion' && !complete ? 'in the sorted prefix' : 'final';
          const pair =
            mode === 'bubble' &&
            !complete &&
            !passOver &&
            (index === state.cursor || index === state.cursor + 1);
          const isKey = mode === 'insertion' && state.key === index;
          const neighbour =
            mode === 'insertion' && state.key !== null && state.key > 0 && index === state.key - 1;
          const isMin = mode === 'selection' && !complete && index === state.min;
          const scanning = mode === 'selection' && !complete && !scanOver && index === state.cursor;
          const label = [
            String(value),
            sealed ? sealedWord : '',
            pair ? 'under the cursor' : '',
            isKey ? 'the key' : '',
            neighbour ? 'its left neighbour' : '',
            isMin ? 'running minimum' : '',
            scanning ? 'being compared' : '',
          ]
            .filter(Boolean)
            .join(', ');
          return (
            <span
              key={index}
              role="listitem"
              className={cn(
                'ripple-tile',
                sealed && 'ripple-tile--sealed',
                pair && 'ripple-tile--pair',
                isKey && 'ripple-tile--key',
                neighbour && 'ripple-tile--neighbour',
                isMin && 'ripple-tile--min',
                scanning && 'ripple-tile--scan',
              )}
              style={{ width, minWidth: '2.2rem' }}
              aria-label={label}
            >
              {value}
            </span>
          );
        })}
      </div>

      <div className="ripple-board__legend">
        {mode === 'bubble' ? (
          <>
            <span className="ripple-board__stat">
              pass {Math.min(state.rounds + 1, Math.max(1, n - 1))} ·{' '}
              {countLabel(state.passSwaps, 'swap')} this pass
            </span>
            <span className="ripple-board__stat">
              {state.swaps} of {countLabel(inversions, 'inversion')} undone
            </span>
            <span className="ripple-board__stat">
              sealed suffix {complete ? n : n - state.boundary} of {n}
            </span>
          </>
        ) : mode === 'insertion' ? (
          <>
            <span className="ripple-board__stat">
              {countLabel(state.rounds, 'key')} placed of {Math.max(0, n - 1)}
            </span>
            <span className="ripple-board__stat">
              {state.swaps} of {countLabel(inversions, 'inversion')} undone
            </span>
            <span className="ripple-board__stat">
              sorted prefix {complete ? n : state.boundary} of {n}
            </span>
          </>
        ) : (
          <>
            <span className="ripple-board__stat">
              round {Math.min(state.rounds + 1, Math.max(1, n - 1))} of {Math.max(1, n - 1)}
            </span>
            <span className="ripple-board__stat">
              {countLabel(state.comparisons, 'comparison')} of {(n * (n - 1)) / 2}
            </span>
            <span className="ripple-board__stat">
              {countLabel(state.swaps, 'swap')} · sorted prefix {complete ? n : state.boundary} of{' '}
              {n}
            </span>
          </>
        )}
      </div>
    </div>
  );
});
