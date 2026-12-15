import { memo, useMemo } from 'react';
import { cn } from '@/lib/utils/cn';
import { useProductEnumBoard } from '../ProductEnumGameProvider';

/**
 * One wheel of the odometer: its label, and its menu top to bottom with what
 * the loop has done to each candidate under the current prefix.
 */
function Wheel({ index }: { index: number }) {
  const { level, state, wheel, spent, complete } = useProductEnumBoard();
  const slot = level.slots[index]!;
  const closed = index < state.path.length;
  const open = !complete && index === wheel;
  const ahead = index > wheel;
  const tried = useMemo(() => new Set(state.tried[index] ?? []), [state.tried, index]);
  const setTo = closed ? state.path[index] : undefined;

  return (
    <div
      className={cn(
        'odometer-board__wheel',
        open && 'odometer-board__wheel--open',
        open && spent && 'odometer-board__wheel--spent',
        ahead && !complete && 'odometer-board__wheel--ahead',
      )}
      role="group"
      aria-label={`${slot.label}${open ? ', open' : closed ? ', set' : ''}`}
    >
      <p className="odometer-board__wheel-label">{slot.label}</p>
      <div className="odometer-board__menu" role="list" aria-label={`${slot.label} menu`}>
        {slot.menu.map((candidate, at) => {
          const isSet = setTo === at;
          const ran = !ahead && tried.has(at) && !isSet;
          const owed = open && !tried.has(at);
          return (
            <span
              key={at}
              role="listitem"
              className={cn(
                'odometer-cell',
                isSet && 'odometer-cell--set',
                ran && 'odometer-cell--ran',
                owed && 'odometer-cell--owed',
              )}
              // The key number is what the player presses, and a wheel may list the
              // same name twice — so the accessible name carries the key too.
              aria-label={`key ${at + 1}, ${candidate}${isSet ? ', set' : ran ? ', already run' : owed ? ', untried' : ''}`}
            >
              <span className="odometer-cell__key" aria-hidden>
                {at + 1}
              </span>
              <span className="odometer-cell__name">{candidate}</span>
            </span>
          );
        })}
      </div>
      <p className="odometer-board__wheel-note">
        {complete
          ? 'done'
          : closed
            ? 'set'
            : open
              ? spent
                ? 'spent · carry'
                : `${slot.menu.length - tried.size} to run`
              : 'waiting'}
      </p>
    </div>
  );
}

export const ProductEnumBoard = memo(function ProductEnumBoard() {
  const { level, state, prefix, total, distinct, complete } = useProductEnumBoard();
  const showPrefix = prefix.length > 0 || state.path.length > 0;
  const openMarks = !complete && state.path.length < level.slots.length;

  return (
    <div
      data-dojo-shake
      className="odometer-board"
      role="group"
      aria-label="A row of wheels enumerating a product"
    >
      <p className="odometer-board__head">
        <span className="odometer-board__phase">{complete ? 'rolled home' : 'rolling'}</span>
        <span className="odometer-board__reading" aria-label="reading so far">
          {/* The open wheels already draw a mark each, so the "nothing yet" dash
              would only be glued to them: it stands in when nothing else does. */}
          {showPrefix ? prefix : openMarks ? null : '—'}
          {openMarks ? (
            <span className="odometer-board__reading-open" aria-hidden>
              {state.path.length > 0 ? (level.joiner ?? '') : ''}
              {/* One mark per wheel still open — the mark is never the joiner, or a
                  four-wheel row would read as seven marks. */}
              {Array.from({ length: level.slots.length - state.path.length }, () => '_').join(
                level.joiner ?? '',
              )}
            </span>
          ) : null}
        </span>
        <span className="odometer-board__count">
          {state.visited} / {total} visited
        </span>
      </p>

      {/* A group, not a list: each wheel is itself a labelled group, and a list
          whose children are groups announces as a list of no items. */}
      <div className="odometer-board__row" role="group" aria-label="Wheels">
        {level.slots.map((_, index) => (
          <Wheel key={index} index={index} />
        ))}
      </div>

      <div className="odometer-board__ledger">
        <p className="odometer-board__ledger-label">
          ledger · {state.emitted.length} of {distinct} distinct
          {state.dupes > 0 ? ` · ${state.dupes} dropped by the key set` : ''}
        </p>
        {/* The empty state is a sentence, not a reading, so the ledger only
            announces as a list once it holds one. */}
        <div
          className="odometer-board__cells"
          role={state.emitted.length > 0 ? 'list' : undefined}
          aria-label={state.emitted.length > 0 ? 'Readings emitted' : undefined}
        >
          {state.emitted.length === 0 ? (
            <span className="odometer-board__empty">nothing emitted yet</span>
          ) : (
            state.emitted.map((reading, index) => (
              <span
                key={index}
                role="listitem"
                className={cn(
                  'odometer-reading',
                  index === state.emitted.length - 1 && !complete && 'odometer-reading--last',
                )}
              >
                {reading}
              </span>
            ))
          )}
        </div>
      </div>
    </div>
  );
});
