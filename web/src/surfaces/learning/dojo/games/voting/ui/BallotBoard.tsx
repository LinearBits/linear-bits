import { memo, useMemo } from 'react';
import { cn } from '@/lib/utils/cn';
import { useBallotBoard } from '../BallotGameProvider';

/** Stable party → tone slot, by order of first appearance in the stream. */
function partyTones(stream: readonly string[]): Map<string, number> {
  const tones = new Map<string, number>();
  for (const glyph of stream) if (!tones.has(glyph)) tones.set(glyph, tones.size % 4);
  return tones;
}

export const BallotBoard = memo(function BallotBoard() {
  const { level, state, ballot, complete } = useBallotBoard();
  const tones = useMemo(() => partyTones(level.stream), [level.stream]);
  // A candidate on an empty dial counts for nothing — the card shows empty,
  // matching the "nobody holds the card" teaching copy.
  const held = state.counter > 0 ? state.candidate : null;

  return (
    <div data-dojo-shake className="ballot-board" role="group" aria-label="Election night count">
      <p className="ballot-board__op">
        {complete || ballot === null ? (
          'count settled'
        ) : (
          <>
            <span className="ballot-board__op-kind">
              ballot {state.index + 1}/{level.stream.length}
            </span>{' '}
            party “{ballot}”
            <span className="ballot-board__op-next">
              {' '}
              · dial {state.counter === 0 ? 'empty' : `holds ${state.counter}`}
            </span>
          </>
        )}
      </p>
      <div className="ballot-board__stream" role="group" aria-label="Ballot stream">
        {level.stream.map((glyph, index) => (
          <span
            key={index}
            className={cn(
              'ballot-board__chip',
              `ballot-board__tone--p${tones.get(glyph)!}`,
              index < state.index && 'ballot-board__chip--spent',
              !complete && index === state.index && 'ballot-board__chip--current',
            )}
            aria-label={`Ballot ${index + 1}: party ${glyph}${index < state.index ? ', counted' : ''}`}
          >
            {glyph}
          </span>
        ))}
      </div>
      <div className="ballot-board__sheet">
        <div
          className={cn(
            'ballot-board__card',
            held === null && 'ballot-board__card--empty',
            held !== null && `ballot-board__tone--p${tones.get(held) ?? 0}`,
          )}
          role="group"
          aria-label={held === null ? 'Candidate card, empty' : `Candidate card: party ${held}`}
        >
          <span className="ballot-board__card-label">candidate</span>
          <span className="ballot-board__card-glyph">{held ?? '—'}</span>
        </div>
        <div
          className="ballot-board__dial"
          role="group"
          aria-label={`Counter dial at ${state.counter}`}
        >
          <span className="ballot-board__dial-label">counter</span>
          <span className="ballot-board__dial-value">{state.counter}</span>
          <span className="ballot-board__dial-pips" aria-hidden>
            {Array.from({ length: state.counter }, (_, pip) => (
              <i key={pip} className="ballot-board__pip ballot-board__pip--filled" />
            ))}
            {state.counter === 0 ? <i className="ballot-board__pip" /> : null}
          </span>
        </div>
      </div>
    </div>
  );
});
